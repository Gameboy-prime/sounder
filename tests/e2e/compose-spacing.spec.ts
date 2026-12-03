import { expect, test } from "@playwright/test";
import { installFakeSpeech } from "./helpers/fake-speech";
import { keyLetters, openApp, wake } from "./helpers/switch";

/**
 * Farnsworth spacing (Requirement 4.14), with Space keydown and keyup only, on the fake clock.
 *
 * The quick test presses calibrate adaptive timing during the first O, so the old scaling
 * (word pause 9 × the learned unit) would add a space after every later letter. With the
 * pause floor the word pause stays at 2160 ms and 1100 ms between letters adds none.
 */

test.describe("Compose: Farnsworth spacing", () => {
  test("letters keyed 1100 ms apart after adaptation write one word with no spaces", async ({
    page,
  }) => {
    await installFakeSpeech(page);
    await openApp(page);
    await wake(page);

    // 980 ms after the 120 ms gap: 1100 ms from each letter's last up to the next down.
    await keyLetters(page, "HELLOTHERE", 980);

    // toHaveText normalises whitespace, so read the raw text.
    const text = await page.getByTestId("message-text").textContent();
    expect(text).toBe("Hellothere");
  });
});
