import { expect, test } from "@playwright/test";
import { installFakeSpeech, spokenTexts } from "./helpers/fake-speech";
import {
  PRESS,
  hold,
  keyLetters,
  keyPattern,
  longHold,
  openApp,
  scanTo,
  tap,
  wait,
  wake,
} from "./helpers/switch";

/**
 * The Alarm, driven with the switch key only (Space down and up), the fake clock and the fake
 * speech.
 */

const SOS = "...---...";

test.describe("Alarm with the switch alone", () => {
  test.beforeEach(async ({ page }) => {
    await installFakeSpeech(page);
    await openApp(page);
    await wake(page);
  });

  test("keyed SOS raises it, taps and holds leave it, a long hold stops it while still down", async ({
    page,
  }) => {
    await keyLetters(page, "HI");
    await expect(page.getByTestId("message-text")).toHaveText("Hi");

    await keyPattern(page, SOS);
    const overlay = page.getByTestId("alarm-overlay");
    await expect(overlay).toBeVisible();
    await expect(overlay).toHaveAttribute("role", "alertdialog");
    await expect.poll(() => spokenTexts(page)).toContain("I need help");

    // Repeated taps and holds in distress do not stop it.
    await tap(page);
    await wait(page, PRESS.gap);
    await expect(overlay).toBeVisible();
    await hold(page);
    await wait(page, PRESS.gap);
    await expect(overlay).toBeVisible();
    await tap(page);
    await hold(page);
    await wait(page, 5_000);
    await expect(overlay).toBeVisible();

    // A long hold stops it as soon as it reaches the long hold, before the switch is released.
    await page.keyboard.down("Space");
    await page.clock.runFor(PRESS.longHold);
    await expect(overlay).toHaveCount(0);
    await page.keyboard.up("Space");

    // The release was swallowed, and the message is unchanged.
    await wait(page, PRESS.wordPause);
    await expect(page.getByTestId("compose")).toBeVisible();
    await expect(page.getByTestId("action-menu")).toHaveCount(0);
    await expect(page.getByTestId("message-text")).toHaveText("Hi");

    // The status line on screen says it stopped, and keeps saying so until the next press.
    await expect(page.getByTestId("status")).toHaveText("Alarm stopped");
    await tap(page);
    await expect(page.getByTestId("status")).not.toHaveText("Alarm stopped");
  });

  test("Alarm in the menu raises it, and it stays through the release and 30 s until a long hold", async ({
    page,
  }) => {
    await longHold(page);
    await expect(page.getByTestId("action-menu")).toBeVisible();
    await scanTo(page, "Alarm");
    await hold(page);

    const overlay = page.getByTestId("alarm-overlay");
    await expect(overlay).toBeVisible();
    await wait(page, PRESS.gap);
    await expect(overlay).toBeVisible();
    await expect.poll(() => spokenTexts(page)).toContain("I need help");

    await wait(page, 30_000);
    await expect(overlay).toBeVisible();

    await longHold(page);
    await expect(overlay).toHaveCount(0);
    await expect(page.getByTestId("compose")).toBeVisible();
    await expect(page.getByTestId("action-menu")).toHaveCount(0);
  });
});
