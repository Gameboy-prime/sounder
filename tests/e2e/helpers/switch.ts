/**
 * Switch-only helpers for end-to-end tests.
 *
 * Everything an operator does here is a Space keydown and keyup. Time is controlled with
 * Playwright's fake clock, so a press lasts exactly as long as the test says and nothing
 * depends on how fast the machine runs.
 */

import type { Page } from "@playwright/test";

/** Timings against the default configuration: unit 240 ms, dot/dash threshold 2 units,
 * long hold 7 units, letter pause 4 units, word pause 9 units.
 *
 * Adaptive timing learns the unit and the dot/dash threshold from these quick presses, but
 * the long hold (1680 ms), letter pause (960 ms) and word pause (2160 ms) hold at their
 * configured values however adaptation settles (Farnsworth spacing). So `letterPause`
 * (1100 ms, 1220 ms counting the gap after the last press) always commits a letter and never
 * adds a space. */
export const PRESS = {
  dot: 120,
  dash: 720,
  longHold: 2200,
  gap: 120,
  letterPause: 1100,
  /** Covers the default word pause (9 units × 240 ms = 2,160 ms) with a 240 ms margin. Waiting
   * this long with the switch up always adds the word space, because the effective word pause
   * is never shorter than configured. */
  wordPause: 2400,
} as const;

const MORSE: Readonly<Record<string, string>> = {
  A: ".-",
  B: "-...",
  C: "-.-.",
  D: "-..",
  E: ".",
  F: "..-.",
  G: "--.",
  H: "....",
  I: "..",
  J: ".---",
  K: "-.-",
  L: ".-..",
  M: "--",
  N: "-.",
  O: "---",
  P: ".--.",
  Q: "--.-",
  R: ".-.",
  S: "...",
  T: "-",
  U: "..-",
  V: "...-",
  W: ".--",
  X: "-..-",
  Y: "-.--",
  Z: "--..",
};

/**
 * Installs the fake clock before the app loads, then opens the app with time paused.
 * The pause is set a little after the page's current fake time, not at a fixed time,
 * because on a busy machine loading can take longer than any fixed offset and
 * `pauseAt` cannot move the clock into the past. If the page has already passed the
 * chosen time, the margin doubles and it tries again.
 */
export async function openApp(page: Page): Promise<void> {
  await page.clock.install({ time: 0 });
  // "./" resolves against the base URL (/sounder/); "/" would load the server root.
  await page.goto("./");
  await pauseClock(page);
}

/**
 * Pauses the installed fake clock a little after the page's current time.
 *
 * The fake clock keeps running in real time until it is paused, so on a loaded machine
 * the page can pass any fixed margin between reading the time and pausing. Read the
 * page's time, pause a little after it, and widen the margin if that is already past.
 * Used by `openApp` and after a reload in the offline test.
 */
export async function pauseClock(page: Page): Promise<void> {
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

/** Presses the switch for `ms` of fake time, then releases it. */
export async function press(page: Page, ms: number): Promise<void> {
  await page.keyboard.down("Space");
  await page.clock.runFor(ms);
  await page.keyboard.up("Space");
}

export const tap = (page: Page) => press(page, PRESS.dot);
export const hold = (page: Page) => press(page, PRESS.dash);
export const longHold = (page: Page) => press(page, PRESS.longHold);

/** Lets fake time pass with the switch up. */
export async function wait(page: Page, ms: number): Promise<void> {
  await page.clock.runFor(ms);
}

/** Keys a dot-dash pattern such as ".-.-", then waits out the letter pause (or `pauseMs`). */
export async function keyPattern(
  page: Page,
  pattern: string,
  pauseMs: number = PRESS.letterPause,
): Promise<void> {
  for (const mark of pattern) {
    await press(page, mark === "." ? PRESS.dot : PRESS.dash);
    await wait(page, PRESS.gap);
  }
  await wait(page, pauseMs);
}

/** Keys letters A to Z, one after the other, waiting `pauseMs` after each letter. */
export async function keyLetters(
  page: Page,
  letters: string,
  pauseMs: number = PRESS.letterPause,
): Promise<void> {
  for (const letter of letters.toUpperCase()) {
    const pattern = MORSE[letter];
    if (!pattern) throw new Error(`No Morse for ${letter}`);
    await keyPattern(page, pattern, pauseMs);
  }
}

/**
 * The first press wakes the app from Welcome and is not keyed. On a new device it then shows the
 * tour, whose hold skips to the welcome choices; there "Start talking" is found by its label and
 * a hold chooses it, which opens Compose. A returning device goes straight to Compose.
 */
export async function wake(page: Page): Promise<void> {
  await press(page, PRESS.dot);
  await wait(page, 200);
  if (await page.getByTestId("tour").isVisible()) await skipTour(page);
  if (await page.getByTestId("welcome-choices").isVisible()) {
    await scanListTo(page, "Start talking", 6);
    await press(page, PRESS.dash);
    await wait(page, 200);
  }
}

/** Waits for every finite CSS animation to end, so an axe scan never sees a half-faded screen. */
export async function animationsSettled(page: Page): Promise<void> {
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((animation) => animation.effect?.getComputedTiming().iterations !== Infinity)
        .map((animation) => animation.finished.catch(() => undefined)),
    ),
  );
}

/** With the tour showing, a hold skips it: on a new device the welcome choices come next. */
async function skipTour(page: Page): Promise<void> {
  await press(page, PRESS.dash);
  await wait(page, 200);
}

/** From Welcome on a new device: the first press shows the tour and a hold skips to the welcome choices. */
export async function reachWelcomeChoices(page: Page): Promise<void> {
  await press(page, PRESS.dot);
  await wait(page, 200);
  await skipTour(page);
}

/** The visible label of the highlighted menu item. */
export function highlightedLabel(page: Page) {
  return page.locator('[data-testid="menu-item"][data-highlighted="true"] .action-menu__label');
}

/**
 * With the menu open, taps until the highlighted item's label is `label`. Space only. Fails
 * after 12 taps, so a missing item cannot loop for ever.
 */
export async function scanTo(page: Page, label: string): Promise<void> {
  for (let taps = 0; taps <= 12; taps++) {
    if ((await highlightedLabel(page).textContent()) === label) return;
    await tap(page);
  }
  throw new Error(`scanTo: "${label}" was not reached within 12 taps`);
}

/** The visible label of the highlighted item in an in-page scan list (Phrases and later screens). */
export function highlightedScanLabel(page: Page) {
  return page.locator(
    '[data-testid="scan-item"][data-highlighted="true"] [data-testid="scan-item-label"]',
  );
}

/**
 * On a scan-list screen, taps until the highlighted item's label is `label`. Space only. Fails
 * after `maxTaps`, so a missing item cannot loop for ever.
 */
export async function scanListTo(page: Page, label: string, maxTaps: number = 40): Promise<void> {
  for (let taps = 0; taps <= maxTaps; taps++) {
    if ((await highlightedScanLabel(page).textContent()) === label) return;
    await tap(page);
  }
  throw new Error(`scanListTo: "${label}" was not reached within ${maxTaps} taps`);
}

export type TestTheme = "telegraph" | "high-contrast" | "paper";

/**
 * Test set-up only, not an operator action: applies a theme by setting its class on `<html>`,
 * so a test can check a screen in every theme quickly. Choosing a theme with the switch is
 * tested in settings-theme.spec.ts. "telegraph" removes both theme classes.
 */
export async function setTheme(page: Page, theme: TestTheme): Promise<void> {
  await page.evaluate((name) => {
    const root = document.documentElement;
    root.classList.remove("theme-high-contrast", "theme-paper");
    if (name !== "telegraph") root.classList.add(`theme-${name}`);
  }, theme);
}

/**
 * From Compose, opens Settings, Learn or About through the menu's More item: a long hold opens
 * the menu, taps reach More, a hold opens its list, taps reach the item and a hold chooses it.
 */
export async function openFromMore(
  page: Page,
  label: "How it works" | "Settings" | "Learn" | "About",
): Promise<void> {
  await longHold(page);
  await scanTo(page, "More");
  await hold(page);
  await scanTo(page, label);
  await hold(page);
  await wait(page, 200);
}
