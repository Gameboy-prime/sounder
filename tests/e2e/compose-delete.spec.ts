import { expect, test } from "@playwright/test";
import { installFakeSpeech } from "./helpers/fake-speech";
import { keyLetters, keyPattern, openApp, wake } from "./helpers/switch";

test.describe("Compose: delete", () => {
  test.beforeEach(async ({ page }) => {
    await installFakeSpeech(page);
    await openApp(page);
    await wake(page);
  });

  test("keys a letter and removes it with the Delete command code", async ({ page }) => {
    await keyLetters(page, "A");
    await expect(page.getByTestId("message-text")).toHaveText("A");
    await keyPattern(page, ".-.-");
    await expect(page.getByTestId("message-prompt")).toBeVisible();
    await expect(page.getByTestId("status")).toHaveText("Deleted a letter");
  });

  test("a sequence that matches nothing is struck through and changes nothing", async ({
    page,
  }) => {
    await keyLetters(page, "A");
    await keyPattern(page, ".......");
    await expect(page.getByTestId("message-text")).toHaveText("A");
    await expect(page.locator(".tape__group.is-rejected")).toHaveCount(1);
    await expect(page.getByTestId("status")).toContainText("Not a letter");
  });
});
