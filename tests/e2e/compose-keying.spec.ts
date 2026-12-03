import { expect, test } from "@playwright/test";
import { installFakeSpeech } from "./helpers/fake-speech";
import { keyLetters, openApp, wake } from "./helpers/switch";

test.describe("Compose: keying", () => {
  test.beforeEach(async ({ page }) => {
    await installFakeSpeech(page);
    await openApp(page);
  });

  test("the first press leaves Welcome and is not keyed", async ({ page }) => {
    await expect(page.getByRole("heading", { name: "Sounder" })).toBeVisible();
    await wake(page);
    await expect(page.getByTestId("compose")).toBeVisible();
    await expect(page.getByTestId("message-prompt")).toHaveText("Tap the key for E");
    await expect(page.getByTestId("tape-group")).toHaveCount(0);
  });

  test("keys HI and shows Hi, with the letters announced", async ({ page }) => {
    await wake(page);
    await keyLetters(page, "H");
    await expect(page.getByTestId("status")).toHaveText("Letter H");
    await keyLetters(page, "I");
    await expect(page.getByTestId("message-text")).toHaveText("Hi");
    await expect(page.getByTestId("status")).toHaveText("Letter I");
    await expect(page.getByTestId("tape-letter").last()).toHaveText("I");
  });

  test("the tree lights the path while keying", async ({ page }) => {
    await wake(page);
    await page.keyboard.down("Space");
    await page.clock.runFor(120);
    await page.keyboard.up("Space");
    await expect(page.locator('[data-testid="tree-node"][data-lit="true"]')).toHaveCount(2);
    await expect(page.getByTestId("morse-tree")).toHaveAttribute("aria-label", /Path dot/);
  });
});
