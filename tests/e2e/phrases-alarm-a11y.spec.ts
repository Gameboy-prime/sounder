import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { installFakeSpeech } from "./helpers/fake-speech";
import type { TestTheme } from "./helpers/switch";
import { hold, longHold, openApp, scanListTo, scanTo, setTheme, wake } from "./helpers/switch";

/**
 * Accessibility of the Phrases_Screen and the Alarm_Overlay: axe with colour contrast enabled
 * in every theme, and the 360 × 640 layout. Every state is reached with Space keydown and keyup
 * only; the theme class is test set-up. Requirements 3.4, 3.7, 14.8 and 24.12.
 */

const THEMES: readonly TestTheme[] = ["telegraph", "high-contrast", "paper"];

/** Runs axe over the whole page with the color-contrast rule explicitly on, with real timers. */
async function axe(page: Page) {
  await page.clock.resume(); // axe uses timers
  return new AxeBuilder({ page })
    .options({ rules: { "color-contrast": { enabled: true } } })
    .analyze();
}

async function openPhrases(page: Page): Promise<void> {
  await longHold(page);
  await scanTo(page, "Phrases");
  await hold(page);
  await expect(page.getByTestId("phrases")).toHaveAttribute("data-view", "list");
}

const STATES: readonly { name: string; reach: (page: Page) => Promise<void> }[] = [
  { name: "the Phrases_Screen", reach: openPhrases },
  {
    name: "the Edit_List",
    reach: async (page) => {
      await openPhrases(page);
      await scanListTo(page, "Edit phrases");
      await hold(page);
      await expect(page.getByTestId("phrases")).toHaveAttribute("data-view", "edit");
    },
  },
  {
    name: "the Delete Confirmation_Step",
    reach: async (page) => {
      await openPhrases(page);
      await scanListTo(page, "Edit phrases");
      await hold(page);
      await scanListTo(page, "Thank you");
      await hold(page);
      await scanListTo(page, "Delete");
      await hold(page);
      await expect(page.getByTestId("phrases")).toHaveAttribute("data-view", "confirm-delete");
    },
  },
  {
    name: "the Alarm_Overlay",
    reach: async (page) => {
      await longHold(page);
      await scanTo(page, "Alarm");
      await hold(page);
      await expect(page.getByTestId("alarm-overlay")).toBeVisible();
    },
  },
];

test.describe("Phrases and Alarm: axe with colour contrast", () => {
  for (const theme of THEMES) {
    for (const state of STATES) {
      test(`${state.name} is clean in ${theme}`, async ({ page }) => {
        await installFakeSpeech(page);
        await openApp(page);
        await setTheme(page, theme); // test set-up, not an operator action
        await wake(page);
        await state.reach(page);
        const results = await axe(page);
        expect(results.violations).toEqual([]);
      });
    }
  }
});

test.describe("Phrases: layout at 360 by 640", () => {
  test("has no page scroll and a key of at least a third of the height", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await installFakeSpeech(page);
    await openApp(page);
    await wake(page);
    await openPhrases(page);
    const overflow = await page.evaluate(() => {
      const root = document.documentElement;
      return {
        page: root.scrollHeight - root.clientHeight,
        sideways: root.scrollWidth - root.clientWidth,
      };
    });
    expect(overflow.page).toBeLessThanOrEqual(0);
    expect(overflow.sideways).toBeLessThanOrEqual(0);
    expect(await page.evaluate(() => document.documentElement.scrollTop)).toBe(0);
    const key = await page
      .getByTestId("phrases")
      .getByRole("button", { name: /^Key/ })
      .boundingBox();
    expect(key?.height ?? 0).toBeGreaterThanOrEqual(640 / 3 - 1);
  });
});
