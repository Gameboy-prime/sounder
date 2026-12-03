import { expect, test } from "@playwright/test";
import { installFakeSpeech, spokenTexts } from "./helpers/fake-speech";
import {
  PRESS,
  highlightedScanLabel,
  hold,
  keyPattern,
  openApp,
  press,
  tap,
  wait,
} from "./helpers/switch";

/**
 * The guided first minute with the switch alone (settings-and-learn Requirement 32.3): from
 * Welcome_Choices to "You said Hi.", with Space down and up only, on the fake clock.
 */
test.describe("Learn: the guided first minute", () => {
  test("a dot, a dash, E, T and HI, and Sounder says Hi", async ({ page }) => {
    await installFakeSpeech(page);
    await openApp(page);

    // The first press wakes Welcome and offers the two choices.
    await tap(page);
    await wait(page, 200);
    await expect(page.getByTestId("welcome-choices")).toBeVisible();
    await expect(highlightedScanLabel(page)).toHaveText("Start talking");
    await tap(page);
    await expect(highlightedScanLabel(page)).toHaveText("Learn Morse first");
    await hold(page);

    const instruction = page.getByTestId("instruction");
    await expect(instruction).toHaveText("Make a dot: tap the switch and let go.");
    await tap(page);
    await wait(page, PRESS.gap);
    await expect(instruction).toHaveText("Hold until the meter reaches Dash, then let go.");
    await press(page, PRESS.dash);
    await wait(page, PRESS.gap);

    await expect(page.getByTestId("target-letter")).toHaveText("E");
    await keyPattern(page, ".");
    await expect(page.getByTestId("target-letter")).toHaveText("T");
    await keyPattern(page, "-");
    await expect(page.getByTestId("target-letter")).toHaveText("H");
    await keyPattern(page, "....");
    await expect(page.getByTestId("target-letter")).toHaveText("I");
    await keyPattern(page, "..");

    await expect(page.getByTestId("screen-title")).toHaveText("You said Hi.");
    await expect(highlightedScanLabel(page)).toHaveText("Start talking");
    expect(await spokenTexts(page)).toContain("Hi");
  });

  test("a wrong letter shows the right path again, with no failure", async ({ page }) => {
    await openApp(page);
    await tap(page);
    await wait(page, 200);
    await tap(page);
    await hold(page);
    await tap(page);
    await wait(page, PRESS.gap);
    await press(page, PRESS.dash);
    await wait(page, PRESS.gap);
    // T where E is asked for.
    await keyPattern(page, "-");
    await expect(page.getByTestId("guidance")).toHaveText("That was T. Follow the lit path to E.");
    await expect(page.getByTestId("target-letter")).toHaveText("E");
  });
});
