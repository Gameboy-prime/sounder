import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { installFakeSpeech } from "./helpers/fake-speech";
import type { TestTheme } from "./helpers/switch";
import { PRESS, animationsSettled, openApp, press, setTheme, wake } from "./helpers/switch";

/**
 * A key that is not the switch. These tests press Enter and a letter on purpose, to prove that
 * Sounder answers them with one polite line and keys nothing; everything an operator does (the
 * wake press, the tap that clears the line) is Space keydown and keyup on the fake clock.
 */

const NOTICE = "Sounder listens to the space bar only. Press it, or click the brass key.";

test.describe("A key that is not the switch, on Welcome", () => {
  test("Enter and a letter get the line, and the space bar clears it and wakes the app", async ({
    page,
  }, testInfo) => {
    await openApp(page);
    const prompt = page.getByTestId("welcome-prompt");
    const normal =
      testInfo.project.name === "mobile-chrome"
        ? "Touch the brass key"
        : "Press the space bar, or click the brass key";
    await expect(prompt).toHaveText(normal);

    await page.keyboard.press("Enter");
    await expect(prompt).toHaveText(NOTICE);
    await page.keyboard.press("KeyA");
    await expect(prompt).toHaveText(NOTICE);
    // Nothing woke the app.
    await expect(page.getByTestId("tour")).toHaveCount(0);
    await expect(page.getByTestId("stray-key-live-region")).toHaveText(NOTICE);

    await page.keyboard.down("Space");
    await expect(prompt).not.toHaveText(NOTICE);
    await page.keyboard.up("Space");
    await expect(page.getByTestId("tour")).toBeVisible();
  });
});

test.describe("A key that is not the switch, on Compose", () => {
  test.beforeEach(async ({ page }) => {
    await installFakeSpeech(page);
    await openApp(page);
    await wake(page);
    await expect(page.getByTestId("compose")).toBeVisible();
  });

  test("Enter and a letter get the line in the status line and key nothing", async ({ page }) => {
    const status = page.getByTestId("status");
    await page.keyboard.press("Enter");
    await expect(status).toHaveText(NOTICE);
    await page.keyboard.press("KeyA");
    await expect(status).toHaveText(NOTICE);
    await page.keyboard.press("Backspace");
    await page.clock.runFor(PRESS.letterPause * 2);
    await expect(page.getByTestId("tape-group")).toHaveCount(0);
    await expect(page.getByTestId("message-prompt")).toBeVisible();
    await expect(page.getByTestId("action-menu")).toHaveCount(0);
  });

  test("the space bar clears the line and keys as usual", async ({ page }) => {
    const status = page.getByTestId("status");
    await page.keyboard.press("Enter");
    await expect(status).toHaveText(NOTICE);
    await page.keyboard.down("Space");
    await expect(status).not.toHaveText(NOTICE);
    await page.clock.runFor(PRESS.dot);
    await page.keyboard.up("Space");
    await expect(page.getByTestId("tape-group")).toHaveCount(1);
  });

  test("Tab, Shift-Tab, modifier keys, function keys and Escape never show the line", async ({
    page,
  }) => {
    for (const key of ["Tab", "Shift+Tab", "Shift", "Control", "Alt", "F6", "Escape"]) {
      await page.keyboard.press(key);
    }
    await expect(page.getByTestId("status")).not.toHaveText(NOTICE);
  });

  test("a stray key does not delay a press that follows it", async ({ page }) => {
    await page.keyboard.press("Enter");
    await press(page, PRESS.dot);
    await page.clock.runFor(PRESS.letterPause);
    await expect(page.getByTestId("message-text")).toHaveText("E");
  });
});

const THEMES: readonly TestTheme[] = ["telegraph", "high-contrast", "paper"];

async function violations(page: Page) {
  await animationsSettled(page);
  await page.clock.resume(); // axe uses timers
  return (
    await new AxeBuilder({ page })
      .options({ rules: { "color-contrast": { enabled: true } } })
      .analyze()
  ).violations;
}

for (const theme of THEMES) {
  test.describe(`The line and the key's press line in ${theme}`, () => {
    test("Welcome with the line shown has no accessibility violations", async ({ page }) => {
      await openApp(page);
      await page.keyboard.press("Enter");
      await setTheme(page, theme);
      expect(await violations(page)).toEqual([]);
    });

    test("Compose with the line shown has no accessibility violations", async ({ page }) => {
      await installFakeSpeech(page);
      await openApp(page);
      await wake(page);
      await page.keyboard.press("Enter");
      await setTheme(page, theme);
      expect(await violations(page)).toEqual([]);
    });

    test("a switch screen with the key's press line has no accessibility violations", async ({
      page,
    }) => {
      await openApp(page);
      await press(page, PRESS.dot);
      await page.clock.runFor(200);
      await expect(page.getByTestId("tour")).toBeVisible();
      await expect(page.getByTestId("key-press-line")).toBeVisible();
      await setTheme(page, theme);
      expect(await violations(page)).toEqual([]);
    });
  });
}
