import { expect, test } from "@playwright/test";
import { installFakeSpeech } from "./helpers/fake-speech";
import {
  PRESS,
  highlightedScanLabel,
  hold,
  keyLetters,
  openApp,
  pauseClock,
  scanListTo,
  tap,
  wait,
} from "./helpers/switch";

/**
 * A returning device goes straight from the first press to Compose: no tour and no choices. A
 * device that chose before the hints existed is never taught by them.
 */
test.describe("Returning device", () => {
  test("the first press after a stored choice opens Compose, with nothing keyed", async ({
    page,
  }) => {
    await installFakeSpeech(page);
    await openApp(page);
    // First visit: tour, choices, Start talking.
    await tap(page);
    await wait(page, 200);
    await hold(page);
    await wait(page, 200);
    await expect(highlightedScanLabel(page)).toHaveText("Try it: a one-minute guide");
    await scanListTo(page, "Start talking", 6);
    await hold(page);
    await wait(page, 200);
    await expect(page.getByTestId("compose")).toBeVisible();

    // The next visit: the choice is stored on this device, so the first press opens Compose.
    await page.reload();
    await pauseClock(page);
    await tap(page);
    await wait(page, 200);
    await expect(page.getByTestId("compose")).toBeVisible();
    await expect(page.getByTestId("tour")).toHaveCount(0);
    await expect(page.getByTestId("welcome-choices")).toHaveCount(0);
    await expect(page.getByTestId("message-prompt")).toBeVisible();
    await expect(page.getByTestId("tape-group")).toHaveCount(0);
  });

  test("a device that chose before the hints existed is never taught", async ({ page }) => {
    // Test set-up, not an operator action: this device already stored its Welcome choice.
    await page.addInitScript(() => {
      localStorage.setItem("sounder:v1:welcome", JSON.stringify({ version: 1, chosen: "start" }));
    });
    await installFakeSpeech(page);
    await openApp(page);
    await tap(page);
    await wait(page, 200);
    await expect(page.getByTestId("compose")).toBeVisible();
    await keyLetters(page, "H");
    await wait(page, PRESS.wordPause);
    await expect(page.getByTestId("status-hint")).toHaveCount(0);
  });
});
