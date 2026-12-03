import { expect, test } from "@playwright/test";
import { installFakeSpeech, spokenTexts } from "./helpers/fake-speech";
import { hold, keyLetters, longHold, openApp, scanTo, tap, wake } from "./helpers/switch";

test.describe("Compose: speak", () => {
  test("keys HI, opens the menu with a long hold, chooses Speak", async ({ page }) => {
    await installFakeSpeech(page);
    await openApp(page);
    await wake(page);
    await keyLetters(page, "HI");
    await expect(page.getByTestId("message-text")).toHaveText("Hi");

    await longHold(page);
    await expect(page.getByTestId("action-menu")).toBeVisible();
    // The top suggestions for "Hi" come first now; scan on to Speak.
    await expect(page.locator('[data-testid="menu-item"] .action-menu__label').first()).toHaveText(
      "His",
    );
    await scanTo(page, "Speak");
    await expect(page.locator('[data-testid="menu-item"][data-highlighted="true"]')).toContainText(
      "Speak",
    );
    await hold(page); // choose

    await expect(page.getByTestId("action-menu")).toHaveCount(0);
    await expect(page.getByTestId("log-entry")).toHaveText("Hi");
    await expect(page.getByTestId("message-prompt")).toBeVisible();
    expect(await spokenTexts(page)).toEqual(["Hi"]);
    await expect(page.getByTestId("status")).toHaveText("Spoken: Hi");
  });

  test("speaks with the keyed Speak code too", async ({ page }) => {
    await installFakeSpeech(page);
    await openApp(page);
    await wake(page);
    await keyLetters(page, "E");
    const { keyPattern } = await import("./helpers/switch");
    await keyPattern(page, ".-.-.");
    expect(await spokenTexts(page)).toEqual(["E"]);
  });

  test("explains when the browser cannot speak, and still shows the message", async ({ page }) => {
    const { installNoSpeech } = await import("./helpers/fake-speech");
    await installNoSpeech(page);
    await openApp(page);
    await wake(page);
    await expect(page.getByTestId("speech-unavailable")).toContainText("no speaking voice");
    await keyLetters(page, "E");
    await longHold(page);
    await scanTo(page, "Speak");
    await hold(page);
    await expect(page.getByTestId("log-entry")).toHaveText("E");
    await expect(page.getByTestId("log-entry")).toHaveClass(/log__entry--large/);
  });

  test("speaking nothing says so and keeps saying it", async ({ page }) => {
    await installFakeSpeech(page);
    await openApp(page);
    await wake(page);
    await longHold(page);
    await tap(page);
    await tap(page);
    await hold(page);
    await expect(page.getByTestId("nothing-to-say")).toBeVisible();
    await page.clock.runFor(30_000);
    await expect(page.getByTestId("nothing-to-say")).toBeVisible();
    expect(await spokenTexts(page)).toEqual([]);
  });
});
