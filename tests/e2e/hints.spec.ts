import { expect, test } from "@playwright/test";
import { installFakeSpeech } from "./helpers/fake-speech";
import { PRESS, hold, keyLetters, longHold, openApp, scanTo, wait, wake } from "./helpers/switch";

/**
 * The first-session hints in the status line, with Space keydown and keyup only: each shows
 * once, in order, and clears when the operator does that thing; the set ends after the first
 * spoken message.
 */
const LETTER = "Pause a little longer to end the word, or keep keying";
const WORD = "Hold the space bar until the meter reaches Menu to open the menu, then choose Speak";
const SUGGESTIONS = "Suggestions are first in the menu";
const PHRASES = "Phrases in the menu has ready-made sentences";

test.describe("First-session hints", () => {
  test("appear in order, one at a time, and stop after the first spoken message", async ({
    page,
  }) => {
    await installFakeSpeech(page);
    await openApp(page);
    await wake(page);
    const hint = page.getByTestId("status-hint");

    // Nothing before the first letter: the empty message already says what to tap.
    await expect(hint).toHaveCount(0);
    await expect(page.getByTestId("message-prompt")).toBeVisible();

    // After the first letter, and while the operator keeps keying.
    await keyLetters(page, "H");
    await expect(hint).toHaveText(LETTER);
    await keyLetters(page, "I");
    await expect(hint).toHaveText(LETTER);

    // After the first word.
    await wait(page, PRESS.wordPause);
    await expect(hint).toHaveText(WORD);

    // Opening the menu ends it; the suggestions hint may show while the menu is open.
    await longHold(page);
    await expect(page.getByTestId("action-menu")).toBeVisible();
    const inMenu = await hint.allTextContents();
    expect(inMenu.every((text) => text === SUGGESTIONS)).toBe(true);

    // Speak: the hints before it are done whether or not they showed; only Phrases remains.
    await scanTo(page, "Speak");
    await hold(page);
    await expect(page.getByTestId("log-entry").last()).toHaveText(/Hi/);
    await expect(hint).toHaveText(PHRASES);

    // The next message's first letter ends the set. No earlier hint comes back.
    await keyLetters(page, "O");
    await expect(hint).toHaveCount(0);
    await wait(page, PRESS.wordPause);
    await expect(hint).toHaveCount(0);
  });

  test("a hint is read once, in its own live region, and the status line keeps the press text", async ({
    page,
  }) => {
    await installFakeSpeech(page);
    await openApp(page);
    await wake(page);
    await keyLetters(page, "H");
    const read = page.getByTestId("live-region").filter({ hasText: LETTER });
    await expect(read).toHaveCount(1);
    await expect(page.getByTestId("status")).not.toContainText(LETTER);
    await expect(page.getByTestId("status-hint")).toHaveAttribute("aria-hidden", "true");
    await keyLetters(page, "I");
    await expect(page.getByTestId("status")).toHaveText(/^Letter I/);
    await expect(read).toHaveCount(1);
  });
});
