import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { installFakeSpeech } from "./helpers/fake-speech";
import type { TestTheme } from "./helpers/switch";
import {
  hold,
  openApp,
  openFromMore,
  scanListTo,
  setTheme,
  tap,
  wait,
  wake,
} from "./helpers/switch";

/**
 * Accessibility of the screens added by settings-and-learn: axe with the colour-contrast rule on,
 * in every theme (Requirement 32.5), and the 360 by 640 layout (Requirement 30.3). Every state is
 * reached with Space keydown and keyup only; the theme class is test set-up.
 */

const THEMES: readonly TestTheme[] = ["telegraph", "high-contrast", "paper"];

async function axe(page: Page) {
  await page.clock.resume(); // axe uses timers
  return new AxeBuilder({ page })
    .options({ rules: { "color-contrast": { enabled: true } } })
    .analyze();
}

const STATES: readonly { name: string; testId: string; reach: (page: Page) => Promise<void> }[] = [
  {
    name: "Welcome_Choices",
    testId: "welcome-choices",
    reach: async (page) => {
      await tap(page);
      await wait(page, 200);
    },
  },
  {
    name: "the Settings_Screen",
    testId: "settings",
    reach: async (page) => {
      await wake(page);
      await openFromMore(page, "Settings");
    },
  },
  {
    name: "the Display group",
    testId: "settings",
    reach: async (page) => {
      await wake(page);
      await openFromMore(page, "Settings");
      await scanListTo(page, "Display");
      await hold(page);
    },
  },
  {
    name: "the About_Screen",
    testId: "about",
    reach: async (page) => {
      await wake(page);
      await openFromMore(page, "About");
    },
  },
  {
    name: "a Lesson",
    testId: "learn",
    reach: async (page) => {
      await wake(page);
      await openFromMore(page, "Learn");
      await scanListTo(page, "Lesson 1");
      await hold(page);
      await expect(page.getByTestId("learn")).toHaveAttribute("data-view", "lesson");
    },
  },
];

test.describe("Settings and Learn: axe with colour contrast", () => {
  for (const theme of THEMES) {
    for (const state of STATES) {
      test(`${state.name} is clean in ${theme}`, async ({ page }) => {
        await installFakeSpeech(page);
        await openApp(page);
        await setTheme(page, theme); // test set-up, not an operator action
        await state.reach(page);
        await expect(page.getByTestId(state.testId)).toBeVisible();
        const results = await axe(page);
        expect(results.violations).toEqual([]);
      });
    }
  }
});

test.describe("Settings and Learn: layout at 360 by 640", () => {
  for (const state of STATES) {
    test(`${state.name} has no page scroll and a key of at least a third of the height`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 360, height: 640 });
      await installFakeSpeech(page);
      await openApp(page);
      await state.reach(page);
      const overflow = await page.evaluate(() => {
        const root = document.documentElement;
        return {
          page: root.scrollHeight - root.clientHeight,
          sideways: root.scrollWidth - root.clientWidth,
        };
      });
      expect(overflow.page).toBeLessThanOrEqual(0);
      expect(overflow.sideways).toBeLessThanOrEqual(0);
      const key = await page
        .getByTestId(state.testId)
        .getByRole("button", { name: /^Key/ })
        .boundingBox();
      expect(key?.height ?? 0).toBeGreaterThanOrEqual(640 / 3 - 1);
    });
  }
});
