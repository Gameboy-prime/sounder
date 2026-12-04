#!/usr/bin/env node
/**
 * Icon generator: renders the icon set in public/icons/ from public/icons/icon.svg.
 *
 *   node tools/icons/generate-icons.mjs          write the PNGs to public/icons/
 *   node tools/icons/generate-icons.mjs --check  render twice into temporary folders and
 *                                                 compare SHA-256 hashes with each other and
 *                                                 with the committed files
 *
 * Rendering uses the Playwright Chromium already installed for the end-to-end tests
 * (`npx playwright install chromium`), at device scale factor 1, so each PNG has exactly its
 * declared pixel size. Transparent icons keep the SVG's transparent corners; the maskable and
 * apple-touch icons draw the unchanged SVG over a full-bleed THEME background, so every pixel
 * is opaque and the artwork stays inside the maskable safe zone (checked by
 * tools/check-pwa-build.mjs).
 *
 * The page has no text, animation or time-dependent content, and Chromium's PNG encoder
 * writes no timestamp, so two runs with the same Chromium build give byte-identical files.
 *
 * Exit 0 on success, 1 with a message on any failure.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ICON_SET } from "../pwa-constants.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const ICONS_DIR = join(ROOT, "public", "icons");
const SOURCE = join(ICONS_DIR, "icon.svg");
const SOURCE_LABEL = "public/icons/icon.svg";

class GeneratorError extends Error {}

async function launchChromium() {
  const { chromium } = await import("@playwright/test");
  try {
    return await chromium.launch();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/Executable doesn't exist|playwright install/i.test(message)) {
      throw new GeneratorError(
        "Chromium is not installed. Run `npx playwright install chromium` first.",
      );
    }
    throw error;
  }
}

/** Renders every icon set file into `outDir`. */
async function renderAll(browser, svg, outDir) {
  const dataUrl = `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
  const context = await browser.newContext({ deviceScaleFactor: 1 });
  try {
    for (const icon of ICON_SET) {
      const page = await context.newPage();
      await page.setViewportSize({ width: icon.size, height: icon.size });
      const background = icon.background === "transparent" ? "transparent" : icon.background;
      await page.setContent(
        `<!doctype html><html><head><style>` +
          `html,body{margin:0;padding:0;background:${background};}` +
          `img{display:block;width:${icon.size}px;height:${icon.size}px;}` +
          `</style></head><body><img alt="" src="${dataUrl}"></body></html>`,
      );
      const decoded = await page.evaluate(async () => {
        const img = document.querySelector("img");
        try {
          await img.decode();
          return img.naturalWidth > 0;
        } catch {
          // An icon that cannot be decoded is reported as broken by the caller.
          return false;
        }
      });
      if (!decoded) throw new GeneratorError(`${SOURCE_LABEL} could not be parsed as SVG.`);
      const png = await page.screenshot({
        type: "png",
        omitBackground: icon.background === "transparent",
        clip: { x: 0, y: 0, width: icon.size, height: icon.size },
      });
      writeFileSync(join(outDir, icon.file), png);
      await page.close();
    }
  } finally {
    await context.close();
  }
}

const sha256 = (path) => createHash("sha256").update(readFileSync(path)).digest("hex");

async function main(argv) {
  const check = argv.includes("--check");
  if (!existsSync(SOURCE)) throw new GeneratorError(`${SOURCE_LABEL} is missing.`);
  const svg = readFileSync(SOURCE, "utf8");
  if (!/<svg[\s>]/.test(svg))
    throw new GeneratorError(`${SOURCE_LABEL} could not be parsed as SVG.`);

  const browser = await launchChromium();
  try {
    if (!check) {
      await renderAll(browser, svg, ICONS_DIR);
      for (const icon of ICON_SET)
        console.log(`generate-icons: wrote public/icons/${icon.file} (${icon.size}x${icon.size}).`);
      return 0;
    }

    const first = mkdtempSync(join(tmpdir(), "sounder-icons-a-"));
    const second = mkdtempSync(join(tmpdir(), "sounder-icons-b-"));
    try {
      await renderAll(browser, svg, first);
      await renderAll(browser, svg, second);
      const failures = [];
      for (const icon of ICON_SET) {
        const a = sha256(join(first, icon.file));
        const b = sha256(join(second, icon.file));
        const committedPath = join(ICONS_DIR, icon.file);
        if (a !== b) failures.push(`${icon.file}: two renders differ (${a} vs ${b})`);
        if (!existsSync(committedPath)) failures.push(`${icon.file}: missing from public/icons/`);
        else if (sha256(committedPath) !== a)
          failures.push(`${icon.file}: the committed file differs from a fresh render`);
        else
          console.log(
            `generate-icons: ${icon.file} is deterministic and matches the committed file.`,
          );
      }
      for (const failure of failures) console.error(`generate-icons: ${failure}.`);
      return failures.length === 0 ? 0 : 1;
    } finally {
      rmSync(first, { recursive: true, force: true });
      rmSync(second, { recursive: true, force: true });
    }
  } finally {
    await browser.close();
  }
}

main(process.argv.slice(2)).then(
  (code) => {
    process.exitCode = code;
  },
  (error) => {
    console.error(`generate-icons: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  },
);
