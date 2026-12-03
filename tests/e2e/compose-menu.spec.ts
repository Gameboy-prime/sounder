import { expect, test } from "@playwright/test";
import { installFakeSpeech } from "./helpers/fake-speech";
import { hold, keyLetters, longHold, openApp, scanTo, tap, wait, wake } from "./helpers/switch";

const highlighted = (page: import("@playwright/test").Page) =>
  page.locator('[data-testid="menu-item"][data-highlighted="true"] .action-menu__label');

// The App's menu now has Phrases right after Speak and Alarm right before Close
// (phrases-and-alarm Requirement 1.3), after "Clear learned words" (suggestions-and-shorthand
// Requirement 7.1), More before Alarm (settings-and-learn Requirement 8.1), and suggestions
// come first whenever the message ends in a token (Requirement 13.1). These tests follow that
// contract with the same switch-only flows.
const MENU_LABELS = [
  "Space",
  "Delete",
  "Speak",
  "Phrases",
  "Clear message",
  "Clear learned words",
  "More",
  "Alarm",
  "Close",
] as const;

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
      ...MENU_LABELS,
    ]);
    await expect(highlighted(page)).toHaveText("Space");
    for (const expected of [...MENU_LABELS.slice(1), "Space"]) {
      await tap(page);
      await expect(highlighted(page)).toHaveText(expected);
    }
    await longHold(page);
    await expect(page.getByTestId("action-menu")).toHaveCount(0);
  });

  test("the Close item closes it", async ({ page }) => {
    await longHold(page);
    for (let i = 0; i < MENU_LABELS.length - 1; i++) await tap(page);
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
    await scanTo(page, "Clear message");
    await hold(page);
    await expect(page.locator('[data-testid="menu-item"] .action-menu__label')).toHaveText([
      "Cancel",
      "Clear message",
    ]);
    await expect(highlighted(page)).toHaveText("Cancel");

    await longHold(page); // back out of the question
    await expect(page.getByTestId("action-menu")).toBeVisible();
    await longHold(page); // close the menu
    await expect(page.getByTestId("message-text")).toHaveText("A");

    await longHold(page);
    await scanTo(page, "Clear message");
    await hold(page);
    await tap(page); // Clear message
    await hold(page);
    await expect(page.getByTestId("message-prompt")).toBeVisible();
    await expect(page.getByTestId("action-menu")).toHaveCount(0);
  });

  test("the Space item adds a space", async ({ page }) => {
    await keyLetters(page, "A");
    await longHold(page);
    // With a token in the message, the first item is now its top suggestion, not Space.
    await expect(page.locator('[data-testid="menu-item"]').first()).toHaveAttribute(
      "id",
      "menu-item-suggestion-0",
    );
    await scanTo(page, "Space");
    await hold(page);
    await keyLetters(page, "B");
    await expect(page.getByTestId("message-text")).toHaveText("A b");
  });

  test("with three suggestions, every item of the open menu shows in full at 360 by 640", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await keyLetters(page, "H");
    await longHold(page);
    const items = page.locator('[data-testid="menu-item"]');
    await expect(items).toHaveCount(MENU_LABELS.length + 3);
    const menu = await page.getByTestId("action-menu").boundingBox();
    expect(menu).not.toBeNull();
    for (const item of await items.all()) {
      const box = await item.boundingBox();
      expect(box).not.toBeNull();
      if (!box || !menu) continue;
      expect(box.y).toBeGreaterThanOrEqual(menu.y);
      expect(box.y + box.height).toBeLessThanOrEqual(menu.y + menu.height + 0.5);
      expect(box.y + box.height).toBeLessThanOrEqual(640);
    }
  });
});
