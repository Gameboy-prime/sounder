/**
 * Switch-only helpers for end-to-end tests.
 *
 * Everything an operator does here is a Space keydown and keyup. Time is controlled with
 * Playwright's fake clock, so a press lasts exactly as long as the test says and nothing
 * depends on how fast the machine runs.
 */

import type { Page } from "@playwright/test";

/** Timings against the default configuration: unit 240 ms, dot/dash threshold 2 units,
 * long hold 7 units, letter pause 4 units, word pause 9 units. */
export const PRESS = {
  dot: 120,
  dash: 720,
  longHold: 2200,
  gap: 120,
  letterPause: 1100,
} as const;

const MORSE: Readonly<Record<string, string>> = {
  A: ".-", B: "-...", C: "-.-.", D: "-..", E: ".", F: "..-.", G: "--.", H: "....", I: "..",
  J: ".---", K: "-.-", L: ".-..", M: "--", N: "-.", O: "---", P: ".--.", Q: "--.-", R: ".-.",
  S: "...", T: "-", U: "..-", V: "...-", W: ".--", X: "-..-", Y: "-.--", Z: "--..",
};

/** Installs the fake clock before the app loads, then opens the app with time paused. */
export async function openApp(page: Page): Promise<void> {
  await page.clock.install({ time: 0 });
  await page.goto("/");
  await page.clock.pauseAt(1000);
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

/**
 * A pause between letters that works whatever the adaptive timing has settled on: it is
 * longer than the default letter pause (960 ms with the gap) and shorter than the word pause
 * once the unit has adapted to fast keying.
 */
export const SAFE_PAUSE = 880;

/** Keys a dot-dash pattern such as ".-.-", then waits out the letter pause (or `pauseMs`). */
export async function keyPattern(page: Page, pattern: string, pauseMs: number = PRESS.letterPause): Promise<void> {
  for (const mark of pattern) {
    await press(page, mark === "." ? PRESS.dot : PRESS.dash);
    await wait(page, PRESS.gap);
  }
  await wait(page, pauseMs);
}

/**
 * Keys letters A to Z, one after the other. Adaptive timing shortens the unit as the keying
 * speeds up, so a long run of letters can use a shorter `pauseMs` to stay under the word pause.
 */
export async function keyLetters(page: Page, letters: string, pauseMs: number = PRESS.letterPause): Promise<void> {
  for (const letter of letters.toUpperCase()) {
    const pattern = MORSE[letter];
    if (!pattern) throw new Error(`No Morse for ${letter}`);
    await keyPattern(page, pattern, pauseMs);
  }
}

/** The first press wakes the app from Welcome and is not keyed. */
export async function wake(page: Page): Promise<void> {
  await press(page, PRESS.dot);
  await wait(page, 200);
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
