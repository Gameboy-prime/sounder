/**
 * Shared helpers for the presentation images (cover-image.mjs and og-image.mjs).
 *
 * The pictures are taken from the real app: `vite preview` serves the production build in
 * dist/ under BASE_PATH, the Playwright Chromium already installed for the end-to-end tests
 * opens it, and every state is reached with Space keydown and keyup on the fake clock, the way
 * tests/e2e/helpers/switch.ts does it (the timings below are copied from there; that module is
 * wired to the Playwright test runner, so a standalone script cannot import it). Nothing is
 * drawn that the app does not show. The finished pictures are composed in the same Chromium
 * from an HTML page, so no image library is needed. Never imported by src/.
 */
import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:net";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { BASE_PATH } from "../pwa-constants.mjs";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const TAGLINE = "Morse code, brought back as a voice";

export class MediaError extends Error {}

/** Press lengths and pauses against the default timing, as in tests/e2e/helpers/switch.ts. */
const PRESS = { dot: 120, dash: 720, gap: 120, letterPause: 1100 };
const MORSE = {
  A: ".-",
  D: "-..",
  E: ".",
  H: "....",
  I: "..",
  N: "-.",
  W: ".--",
};
/** The Speak prosign, and the space command. */
const SPEAK = ".-.-.";
const SPACE = "..--";

/** The colours and fonts of the Telegraph theme, read from the one place they are declared. */
export function readTokens() {
  const css = readFileSync(join(ROOT, "src", "ui", "theme.css"), "utf8");
  const token = (name) => {
    const found = new RegExp(`--color-${name}:\\s*(#[0-9a-fA-F]{6})`).exec(css);
    if (!found) throw new MediaError(`src/ui/theme.css has no --color-${name} token.`);
    return found[1];
  };
  return { ink: token("ink"), paper: token("paper"), muted: token("muted"), brass: token("brass") };
}

/** The Fraunces and Atkinson files the app bundles, embedded so the composed page needs no network. */
function fontFaces() {
  const face = (family, weight, pkg, file) => {
    const path = join(ROOT, "node_modules", "@fontsource", pkg, "files", file);
    const data = readFileSync(path).toString("base64");
    return (
      `@font-face{font-family:"${family}";font-weight:${weight};font-style:normal;` +
      `src:url(data:font/woff2;base64,${data}) format("woff2");}`
    );
  };
  return [
    face("Fraunces", 600, "fraunces", "fraunces-latin-600-normal.woff2"),
    face(
      "Atkinson Hyperlegible",
      400,
      "atkinson-hyperlegible",
      "atkinson-hyperlegible-latin-400-normal.woff2",
    ),
  ].join("");
}

async function freePort() {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

/** Serves dist/ under BASE_PATH on a free port. Returns the address and a way to stop it. */
export async function startPreview() {
  if (!existsSync(join(ROOT, "dist", "index.html"))) {
    throw new MediaError("dist/ is missing. Run `npm run build` first.");
  }
  const { preview } = await import("vite");
  const port = await freePort();
  const server = await preview({
    root: ROOT,
    logLevel: "error",
    preview: { port, strictPort: true, host: "127.0.0.1", open: false },
  });
  return {
    url: `http://127.0.0.1:${port}${BASE_PATH}`,
    stop: () => new Promise((resolve) => server.httpServer.close(() => resolve())),
  };
}

export async function launchChromium() {
  const { chromium } = await import("@playwright/test");
  try {
    return await chromium.launch();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/Executable doesn't exist|playwright install/i.test(message)) {
      throw new MediaError(
        "Chromium is not installed. Run `npx playwright install chromium` first.",
      );
    }
    throw error;
  }
}

/** A speechSynthesis that has a voice, so the screen shows no "no speaking voice" note. */
async function installFakeSpeech(page) {
  await page.addInitScript(() => {
    const voice = {
      voiceURI: "v",
      name: "Voice",
      lang: "en-US",
      default: true,
      localService: true,
    };
    const fake = {
      speak() {},
      cancel() {},
      getVoices: () => [voice],
      addEventListener() {},
      removeEventListener() {},
    };
    Object.defineProperty(window, "speechSynthesis", { value: fake, configurable: true });
  });
}

/** Opens the app on the fake clock, paused a little after the page's own time. */
async function openOnFakeClock(page, url) {
  await page.clock.install({ time: 0 });
  await page.goto(url);
  for (let margin = 50; ; margin *= 2) {
    const now = await page.evaluate(() => Date.now());
    try {
      await page.clock.pauseAt(now + margin);
      return;
    } catch (error) {
      const past =
        error instanceof Error && error.message.includes("Cannot fast-forward to the past");
      if (!past || margin >= 60_000) throw error;
    }
  }
}

async function press(page, ms) {
  await page.keyboard.down("Space");
  await page.clock.runFor(ms);
  await page.keyboard.up("Space");
}

async function keyPattern(page, pattern, pauseMs = PRESS.letterPause) {
  for (const mark of pattern) {
    await press(page, mark === "." ? PRESS.dot : PRESS.dash);
    await page.clock.runFor(PRESS.gap);
  }
  await page.clock.runFor(pauseMs);
}

async function keyLetters(page, letters) {
  for (const letter of letters) await keyPattern(page, MORSE[letter]);
}

async function newPage(browser, url, viewport) {
  // Dark colour scheme: the first-run theme follows the system, so this is Telegraph.
  // Service workers are blocked so no "Ready offline" note appears in a picture.
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: 1,
    colorScheme: "dark",
    reducedMotion: "no-preference",
    serviceWorkers: "block",
  });
  const page = await context.newPage();
  await installFakeSpeech(page);
  return { page, context, url };
}

/** Lets the app's own CSS animations end (they run in real time, not on the fake clock). */
async function settle(page) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500);
}

/**
 * Compose on a returning device with one message said and another half written: "I need wa",
 * with its suggestion showing. Returns a PNG of the viewport.
 */
export async function captureCompose(browser, url, viewport) {
  const { page, context } = await newPage(browser, url, viewport);
  try {
    await page.addInitScript(() =>
      localStorage.setItem("sounder:v1:welcome", JSON.stringify({ version: 1, chosen: "start" })),
    );
    await openOnFakeClock(page, url);
    await press(page, PRESS.dot); // the waking press is not keyed
    await page.clock.runFor(200);
    await keyLetters(page, "HI");
    await keyPattern(page, SPEAK);
    await keyLetters(page, "I");
    await keyPattern(page, SPACE);
    await keyLetters(page, "NEED");
    await keyPattern(page, SPACE);
    await keyLetters(page, "WA");
    for (let i = 0; i < 40; i++) {
      if ((await page.getByTestId("compose").getAttribute("data-word-list")) === "ready") break;
      await page.clock.runFor(50);
    }
    await page.clock.runFor(200);
    await settle(page);
    return await page.screenshot({ type: "png" });
  } finally {
    await context.close();
  }
}

/** The first card of the tour on a new device, played to its complete picture. */
export async function captureTourCard(browser, url, viewport) {
  const { page, context } = await newPage(browser, url, viewport);
  try {
    await openOnFakeClock(page, url);
    await press(page, PRESS.dot); // the first press shows the tour
    await page.clock.runFor(200);
    await page.getByTestId("tour").waitFor();
    await page.clock.runFor(13_000);
    await settle(page);
    return await page.screenshot({ type: "png" });
  } finally {
    await context.close();
  }
}

/**
 * Draws a picture from `body` (HTML, absolutely positioned inside a `width` by `height` stage)
 * and returns it as a PNG of exactly that size.
 */
export async function renderPicture(browser, { width, height, body }) {
  const { ink } = readTokens();
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
  try {
    const page = await context.newPage();
    await page.setContent(
      `<!doctype html><html><head><meta charset="utf-8"><style>${fontFaces()}` +
        `html,body{margin:0;padding:0;background:${ink};}` +
        `.stage{position:relative;width:${width}px;height:${height}px;overflow:hidden;background:${ink};}` +
        `.shot{position:absolute;display:block;border-radius:16px;` +
        `box-shadow:0 0 0 2px rgba(242,232,213,0.22),0 24px 48px rgba(0,0,0,0.55);}` +
        `</style></head><body><div class="stage">${body}</div></body></html>`,
    );
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map((image) => image.decode()));
    });
    return await page.screenshot({
      type: "png",
      clip: { x: 0, y: 0, width, height },
    });
  } finally {
    await context.close();
  }
}

export const dataUrl = (png) => `data:image/png;base64,${png.toString("base64")}`;
