import { expect, test } from "@playwright/test";
import { installFakeSpeech } from "./helpers/fake-speech";
import { hold, keyLetters, longHold, openApp, tap, wait, wake } from "./helpers/switch";

const highlighted = (page: import("@playwright/test").Page) =>
  page.locator('[data-testid="menu-item"][data-highlighted="true"] .action-menu__label');

test.describe("Compose: action menu with the switch alone", () => {
  test.beforeEach(async ({ page }) => {
    await installFakeSpeech(page);
    await openApp(page);
    await wake(page);
  });

  test("opens, scans, wraps and closes", async ({ page }) => {
    await longHold(page);
    await expect(page.getByTestId("action-menu")).toBeVisible();
    await expect(page.locator('[data-testid="menu-item"] .action-menu__label')).toHaveText([
      "Space",
      "Delete",
      "Speak",
      "Clear message",
      "Close",
    ]);
    await expect(highlighted(page)).toHaveText("Space");
    for (const expected of ["Delete", "Speak", "Clear message", "Close", "Space"]) {
      await tap(page);
      await expect(highlighted(page)).toHaveText(expected);
    }
    await longHold(page);
    await expect(page.getByTestId("action-menu")).toHaveCount(0);
  });

  test("the Close item closes it", async ({ page }) => {
    await longHold(page);
    for (let i = 0; i < 4; i++) await tap(page);
    await expect(highlighted(page)).toHaveText("Close");
    await hold(page);
    await expect(page.getByTestId("action-menu")).toHaveCount(0);
  });

  test("no timer closes the menu", async ({ page }) => {
    await longHold(page);
    await wait(page, 120_000);
    await expect(page.getByTestId("action-menu")).toBeVisible();
  });

  test("Clear message asks first: Cancel keeps the message, Clear removes it", async ({ page }) => {
    await keyLetters(page, "A");
    await longHold(page);
    for (let i = 0; i < 3; i++) await tap(page);
    await hold(page);
    await expect(page.locator('[data-testid="menu-item"] .action-menu__label')).toHaveText(["Cancel", "Clear message"]);
    await expect(highlighted(page)).toHaveText("Cancel");

    await longHold(page); // back out of the question
    await expect(page.getByTestId("action-menu")).toBeVisible();
    await longHold(page); // close the menu
    await expect(page.getByTestId("message-text")).toHaveText("A");

    await longHold(page);
    for (let i = 0; i < 3; i++) await tap(page);
    await hold(page);
    await tap(page); // Clear message
    await hold(page);
    await expect(page.getByTestId("message-prompt")).toBeVisible();
    await expect(page.getByTestId("action-menu")).toHaveCount(0);
  });

  test("the Space item adds a space", async ({ page }) => {
    await keyLetters(page, "A");
    await longHold(page);
    await hold(page); // Space is first
    await keyLetters(page, "B");
    await expect(page.getByTestId("message-text")).toHaveText("A b");
  });
});
