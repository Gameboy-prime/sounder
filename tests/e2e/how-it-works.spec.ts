import { expect, test } from "@playwright/test";
import { installFakeSpeech } from "./helpers/fake-speech";
import { PRESS, hold, keyLetters, openApp, openFromMore, tap, wait, wake } from "./helpers/switch";

/**
 * "How it works" in the More list replays the tour and returns to where the operator was, with
 * the message unchanged, and teaches the first-session hints again.
 */
test.describe("How it works", () => {
  test("replays the four cards and returns to Compose with the message unchanged", async ({
    page,
  }) => {
    await installFakeSpeech(page);
    await openApp(page);
    await wake(page);
    await keyLetters(page, "HI");
    await expect(page.getByTestId("message-text")).toContainText("Hi");

    await openFromMore(page, "How it works");
    await expect(page.getByTestId("tour")).toBeVisible();
    await expect(page.getByTestId("tour-progress")).toHaveAttribute("aria-label", "1 of 4");
    for (const card of [2, 3, 4]) {
      await tap(page);
      await wait(page, 200);
      await expect(page.getByTestId("tour-progress")).toHaveAttribute("aria-label", `${card} of 4`);
    }

    // A hold leaves the replay for Compose; the message is where it was.
    await hold(page);
    await wait(page, 200);
    await expect(page.getByTestId("compose")).toBeVisible();
    await expect(page.getByTestId("message-text")).toContainText("Hi");
  });

  test("a long hold on the first card also returns to Compose", async ({ page }) => {
    await openApp(page);
    await wake(page);
    await openFromMore(page, "How it works");
    await expect(page.getByTestId("tour")).toBeVisible();
    await page.keyboard.down("Space");
    await page.clock.runFor(PRESS.longHold);
    await page.keyboard.up("Space");
    await wait(page, 200);
    await expect(page.getByTestId("compose")).toBeVisible();
  });
});
