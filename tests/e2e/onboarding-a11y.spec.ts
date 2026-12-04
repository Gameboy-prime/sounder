import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { installFakeSpeech } from "./helpers/fake-speech";
import type { TestTheme } from "./helpers/switch";
import {
  animationsSettled,
  openApp,
  reachWelcomeChoices,
  setTheme,
  tap,
  wait,
} from "./helpers/switch";

/**
 * Accessibility of the first minute: axe with colour contrast on the Welcome screen, each tour
 * card and the Welcome choices, in every theme. Each screen is scanned after its picture has
 * played to its complete frame and its fade-in has ended, so the scan sees the whole screen and
 * resuming real timers leaves nothing running.
 */
const THEMES: readonly TestTheme[] = ["telegraph", "high-contrast", "paper"];

/** Longer than the longest scene's play time. */
const SCENE_SETTLED_MS = 13_000;

async function axe(page: Page) {
  await animationsSettled(page);
  await page.clock.resume(); // axe uses timers
  return new AxeBuilder({ page })
    .options({ rules: { "color-contrast": { enabled: true } } })
    .analyze();
}

for (const theme of THEMES) {
  test.describe(`The first minute in ${theme}`, () => {
    test("the Welcome screen is clean", async ({ page }) => {
      await installFakeSpeech(page);
      await openApp(page);
      await setTheme(page, theme);
      await wait(page, SCENE_SETTLED_MS - 4_000);
      expect((await axe(page)).violations).toEqual([]);
    });

    for (const card of [1, 2, 3, 4]) {
      test(`tour card ${card} is clean`, async ({ page }) => {
        await installFakeSpeech(page);
        await openApp(page);
        await setTheme(page, theme);
        await tap(page);
        await wait(page, 200);
        for (let i = 1; i < card; i++) {
          await tap(page);
          await wait(page, 200);
        }
        await expect(page.getByTestId("tour-progress")).toHaveAttribute(
          "aria-label",
          `${card} of 4`,
        );
        await wait(page, SCENE_SETTLED_MS);
        expect((await axe(page)).violations).toEqual([]);
      });
    }

    // Every card in turn is the highlighted one, so the raised background is checked on each.
    for (const taps of [0, 1, 2]) {
      test(`the Welcome choices are clean with card ${taps + 1} highlighted`, async ({ page }) => {
        await installFakeSpeech(page);
        await openApp(page);
        await setTheme(page, theme);
        await reachWelcomeChoices(page);
        await expect(page.getByTestId("welcome-choices")).toBeVisible();
        for (let i = 0; i < taps; i++) await tap(page);
        expect((await axe(page)).violations).toEqual([]);
      });
    }
  });
}
