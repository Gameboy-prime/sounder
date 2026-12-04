import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { installFakeSpeech, spokenTexts } from "./helpers/fake-speech";
import {
  PRESS,
  highlightedScanLabel,
  hold,
  keyLetters,
  longHold,
  openApp,
  scanListTo,
  scanTo,
  tap,
  wait,
  wake,
} from "./helpers/switch";

/**
 * The Phrases screen, driven with the switch key only (Space down and up), the fake clock and
 * the fake speech.
 */

const DEFAULT_PHRASES = [
  "Yes",
  "No",
  "Thank you",
  "I need help",
  "I am in pain",
  "I am thirsty",
  "I need the bathroom",
  "Please wait",
  "I love you",
] as const;

const phraseLabels = (page: Page) =>
  page.locator('[data-testid="scan-item"][data-kind="phrase"] [data-testid="scan-item-label"]');
const itemLabels = (page: Page) =>
  page.locator('[data-testid="scan-item"] [data-testid="scan-item-label"]');
const view = (page: Page) => page.getByTestId("phrases");

/** From Compose: long hold opens the menu, taps reach Phrases, a hold chooses it. */
async function openPhrases(page: Page): Promise<void> {
  await longHold(page);
  await expect(page.getByTestId("action-menu")).toBeVisible();
  await scanTo(page, "Phrases");
  await hold(page);
  await expect(view(page)).toBeVisible();
  await expect(view(page)).toHaveAttribute("data-view", "list");
}

test.describe("Phrases with the switch alone", () => {
  test.beforeEach(async ({ page }) => {
    await installFakeSpeech(page);
    await openApp(page);
    await wake(page);
  });

  test("with nothing to add, Add current message is not in the list and every row can be chosen", async ({
    page,
  }) => {
    await openPhrases(page);
    await expect(itemLabels(page)).toHaveText([...DEFAULT_PHRASES, "Edit phrases", "Back"]);
    await expect(page.getByTestId("phrases-unavailable")).toHaveText(
      "Add current message is not available. Nothing to add. Write a message in Compose first.",
    );
    // No row is marked unavailable, and the highlight can land on each one.
    await expect(page.locator('[aria-disabled="true"]')).toHaveCount(0);
    await scanListTo(page, "Edit phrases");
    await hold(page);
    await expect(view(page)).toHaveAttribute("data-view", "edit");
  });

  test("speaks Thank you, and the log shows it back in Compose", async ({ page }) => {
    await openPhrases(page);
    await expect(phraseLabels(page)).toHaveText([...DEFAULT_PHRASES]);
    await expect(highlightedScanLabel(page)).toHaveText("Yes");
    await tap(page);
    await tap(page);
    await expect(highlightedScanLabel(page)).toHaveText("Thank you");
    await hold(page);
    expect(await spokenTexts(page)).toContain("Thank you");
    // The spoken phrase stays highlighted.
    await expect(highlightedScanLabel(page)).toHaveText("Thank you");

    await longHold(page);
    await expect(page.getByTestId("compose")).toBeVisible();
    await expect(page.getByTestId("phrases")).toHaveCount(0);
    await expect(page.getByTestId("log")).toContainText("Thank you");
  });

  test("adds the message, moves it up, deletes it and restores the defaults", async ({ page }) => {
    await keyLetters(page, "HI");
    await expect(page.getByTestId("message-text")).toHaveText("Hi");
    await openPhrases(page);

    // Add current message: the list ends with "Hi", which is highlighted.
    await scanListTo(page, "Add current message");
    await hold(page);
    await expect(phraseLabels(page)).toHaveText([...DEFAULT_PHRASES, "Hi"]);
    await expect(highlightedScanLabel(page)).toHaveText("Hi");
    await expect(page.getByTestId("phrases-status")).toHaveText("Added. Hi");

    // Edit phrases, choose "Hi", Move up.
    await scanListTo(page, "Edit phrases");
    await hold(page);
    await expect(view(page)).toHaveAttribute("data-view", "edit");
    await expect(itemLabels(page)).toHaveText([
      ...DEFAULT_PHRASES,
      "Hi",
      "Restore defaults",
      "Back",
    ]);
    await scanListTo(page, "Hi");
    await hold(page);
    await expect(view(page)).toHaveAttribute("data-view", "actions");
    await expect(page.getByTestId("phrases-title")).toHaveText("Hi");
    await expect(itemLabels(page)).toHaveText(["Move up", "Delete", "Back"]);
    await expect(highlightedScanLabel(page)).toHaveText("Move up");
    await hold(page);
    await expect(page.getByTestId("phrases-status")).toHaveText("Moved up. 9 of 10");
    await expect(view(page).getByTestId("live-region")).toHaveText("Moved up. 9 of 10");

    // Back to the edit list to see the moved list: "Hi" is ninth and still highlighted.
    await longHold(page);
    await expect(view(page)).toHaveAttribute("data-view", "edit");
    const moved = [...DEFAULT_PHRASES.slice(0, 8), "Hi", "I love you"];
    await expect(phraseLabels(page)).toHaveText(moved);
    await expect(highlightedScanLabel(page)).toHaveText("Hi");

    // Delete with its confirmation: Cancel first, then Delete.
    await hold(page);
    await scanListTo(page, "Delete");
    await hold(page);
    await expect(view(page)).toHaveAttribute("data-view", "confirm-delete");
    await expect(itemLabels(page)).toHaveText(["Cancel", "Delete"]);
    await expect(highlightedScanLabel(page)).toHaveText("Cancel");
    await tap(page);
    await hold(page);
    await expect(view(page)).toHaveAttribute("data-view", "edit");
    await expect(phraseLabels(page)).toHaveText([...DEFAULT_PHRASES.slice(0, 8), "I love you"]);
    await expect(page.getByTestId("phrases-status")).toHaveText("Deleted. Hi");

    // Restore defaults with its confirmation.
    await scanListTo(page, "Restore defaults");
    await hold(page);
    await expect(view(page)).toHaveAttribute("data-view", "confirm-restore");
    await expect(itemLabels(page)).toHaveText(["Cancel", "Restore defaults"]);
    await expect(highlightedScanLabel(page)).toHaveText("Cancel");
    await tap(page);
    await hold(page);
    await expect(view(page)).toHaveAttribute("data-view", "edit");
    await expect(phraseLabels(page)).toHaveText([...DEFAULT_PHRASES]);
    await expect(page.getByTestId("phrases-status")).toHaveText("Default phrases restored");

    // Back to the top list, which shows the same phrases.
    await longHold(page);
    await expect(view(page)).toHaveAttribute("data-view", "list");
    await expect(phraseLabels(page)).toHaveText([...DEFAULT_PHRASES]);
  });

  test("a long hold goes back one level, and nothing moves on a timer", async ({ page }) => {
    await openPhrases(page);
    await scanListTo(page, "Edit phrases");
    await hold(page);
    await scanListTo(page, "No");
    await hold(page);
    await scanListTo(page, "Delete");
    await hold(page);

    // A confirmation: nothing moves while 60 s pass, then a long hold goes back to the actions.
    await expect(view(page)).toHaveAttribute("data-view", "confirm-delete");
    await expect(highlightedScanLabel(page)).toHaveText("Cancel");
    await wait(page, 60_000);
    await expect(view(page)).toHaveAttribute("data-view", "confirm-delete");
    await expect(highlightedScanLabel(page)).toHaveText("Cancel");
    await longHold(page);
    await expect(view(page)).toHaveAttribute("data-view", "actions");
    await expect(page.getByTestId("phrases-title")).toHaveText("No");
    await expect(highlightedScanLabel(page)).toHaveText("Delete");
    // Nothing was deleted.
    await expect(itemLabels(page)).toHaveText(["Move up", "Delete", "Back"]);

    // The phrase actions: still after 60 s, then a long hold goes back to the edit list.
    await wait(page, 60_000);
    await expect(view(page)).toHaveAttribute("data-view", "actions");
    await expect(highlightedScanLabel(page)).toHaveText("Delete");
    await longHold(page);
    await expect(view(page)).toHaveAttribute("data-view", "edit");
    await expect(highlightedScanLabel(page)).toHaveText("No");
    await expect(phraseLabels(page)).toHaveText([...DEFAULT_PHRASES]);

    // The edit list: still after 60 s, then a long hold goes back to the top list.
    await wait(page, 60_000);
    await expect(view(page)).toHaveAttribute("data-view", "edit");
    await expect(highlightedScanLabel(page)).toHaveText("No");
    await longHold(page);
    await expect(view(page)).toHaveAttribute("data-view", "list");
    await expect(highlightedScanLabel(page)).toHaveText("Edit phrases");

    // The top list: still after 60 s, then a long hold leaves to Compose.
    await wait(page, 60_000);
    await expect(view(page)).toHaveAttribute("data-view", "list");
    await expect(highlightedScanLabel(page)).toHaveText("Edit phrases");
    await longHold(page);
    await expect(page.getByTestId("compose")).toBeVisible();
    await wait(page, PRESS.gap);
    expect(await spokenTexts(page)).toEqual([]);
  });
});
