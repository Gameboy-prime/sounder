import { test } from "@playwright/test";
import { installFakeSpeech } from "./helpers/fake-speech";
import type { TestTheme } from "./helpers/switch";
import {
  animationsSettled,
  hold,
  keyLetters,
  openApp,
  scanListTo,
  setTheme,
  tap,
  wait,
} from "./helpers/switch";

/**
 * Screenshots of the first minute: Welcome, the four tour cards and Compose with its first
 * hint, in all three themes at 360 by 640, 390 by 844 and 1280 by 800. Skipped in the normal
 * run because it writes files; `npm run screenshots` runs it. Every state is reached with Space
 * keydown and keyup only, on the fake clock; the theme class is test set-up.
 *
 * Each screen is shot after its picture has played to its complete frame, so the file shows the
 * whole idea and is the same on every run.
 */
test.skip(!process.env["SCREENSHOTS"], "Run with npm run screenshots");

const SIZES = [
  { width: 360, height: 640 },
  { width: 390, height: 844 },
  { width: 1280, height: 800 },
] as const;
const THEMES: readonly TestTheme[] = ["telegraph", "high-contrast", "paper"];

/** Longer than the longest scene's play time, so the picture rests on its complete frame. */
const SCENE_SETTLED_MS = 13_000;

for (const { width, height } of SIZES) {
  for (const theme of THEMES) {
    test(`onboarding screenshots in ${theme} at ${width}x${height}`, async ({ page }) => {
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

      // The demonstration at rest on its complete frame, then the first press.
      // The pictures settle and the Welcome screen has faded in before each shot.
      await wait(page, SCENE_SETTLED_MS - 4_000);
      await animationsSettled(page);
      await shot("welcome");
      await tap(page);
      await wait(page, SCENE_SETTLED_MS);

      for (const card of [1, 2, 3, 4]) {
        await animationsSettled(page);
        await shot(`tour-${card}`);
        if (card < 4) {
          await tap(page);
          await wait(page, SCENE_SETTLED_MS);
        }
      }

      // The last tap shows the choices; Start talking opens Compose with its first hint.
      await tap(page);
      await wait(page, 200);
      await scanListTo(page, "Start talking", 6);
      await hold(page);
      await wait(page, 200);
      await keyLetters(page, "H");
      await shot("compose-hint");
    });
  }
}
