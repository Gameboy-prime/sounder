import { test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { installFakeSpeech } from "./helpers/fake-speech";
import type { TestTheme } from "./helpers/switch";
import {
  PRESS,
  hold,
  keyLetters,
  longHold,
  openApp,
  openFromMore,
  press,
  reachWelcomeChoices,
  scanListTo,
  setTheme,
  tap,
  wait,
} from "./helpers/switch";

/**
 * Screenshots of the Settings, Learn and About screens and their states, in all three themes at
 * 360 by 640, 390 by 844 and 1280 by 800. Skipped in the normal run because it
 * writes files; `npm run screenshots` runs it. Every state is reached with Space keydown and
 * keyup only, on the fake clock; the theme class is test set-up.
 */
test.skip(!process.env["SCREENSHOTS"], "Run with npm run screenshots");

const SIZES = [
  { width: 360, height: 640 },
  { width: 390, height: 844 },
  { width: 1280, height: 800 },
] as const;
const THEMES: readonly TestTheme[] = ["telegraph", "high-contrast", "paper"];

async function settingsStates(page: Page, shot: (name: string) => Promise<void>): Promise<void> {
  await openFromMore(page, "Settings");
  await shot("settings-groups");

  await scanListTo(page, "Timing");
  await hold(page);
  await shot("settings-timing");

  // Unit: the number editor with its ruler and the timing preview.
  await hold(page);
  await tap(page);
  await tap(page);
  await shot("settings-unit-editor");
  await longHold(page);

  await scanListTo(page, "Long hold");
  await hold(page);
  await tap(page);
  await shot("settings-timing-preview");
  await longHold(page);
  await longHold(page);

  await scanListTo(page, "Display");
  await hold(page);
  await hold(page);
  await scanListTo(page, "High contrast");
  await shot("settings-theme-options");
  await longHold(page);

  await scanListTo(page, "Text size");
  await hold(page);
  for (let i = 0; i < 4; i++) await tap(page);
  await shot("settings-text-size");
  await longHold(page);
  await longHold(page);

  await scanListTo(page, "Data");
  await hold(page);
  await scanListTo(page, "Reset everything");
  await hold(page);
  await shot("settings-confirm");
  await longHold(page);
  await longHold(page);
  await longHold(page);
}

async function learnStates(page: Page, shot: (name: string) => Promise<void>): Promise<void> {
  await openFromMore(page, "Learn");
  await shot("learn-lessons");
  await scanListTo(page, "Lesson 1");
  await hold(page);
  await shot("learn-lesson");
  // E T, then "tee" and the pair "et": the lesson is done and its card is stamped.
  await keyLetters(page, "ETTEEET");
  await shot("learn-lessons-stamp");

  await scanListTo(page, "First minute");
  await hold(page);
  await tap(page);
  await wait(page, PRESS.gap);
  await press(page, PRESS.dash);
  await wait(page, PRESS.gap);
  await keyLetters(page, "ETHI");
  await shot("learn-guide-end");
}

for (const { width, height } of SIZES) {
  for (const theme of THEMES) {
    test(`settings and learn screenshots in ${theme} at ${width}x${height}`, async ({ page }) => {
      test.setTimeout(120_000);
      const shot = async (name: string) => {
        await page.evaluate(() => document.fonts.ready);
        await page.screenshot({
          path: `docs/screenshots/${name}-${theme}-${width}x${height}.png`,
        });
      };
      await page.setViewportSize({ width, height });
      await installFakeSpeech(page);
      await openApp(page);
      await setTheme(page, theme);

      await reachWelcomeChoices(page);
      await shot("welcome-choices");
      await scanListTo(page, "Start talking", 6);
      await hold(page);
      await wait(page, 200);

      await settingsStates(page, shot);
      await openFromMore(page, "About");
      await shot("about");
      await scanListTo(page, "Timeline");
      await shot("about-timeline");
      await longHold(page);
      await learnStates(page, shot);
    });
  }
}
