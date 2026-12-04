import { expect, test } from "@playwright/test";
import { installFakeSpeech } from "./helpers/fake-speech";
import { highlightedScanLabel, hold, openApp, tap, wait } from "./helpers/switch";

/**
 * A new visitor's first minute, with Space keydown and keyup only, on the fake clock: the
 * demonstration on Welcome, the four cards of the tour, the choices, and the first step of the
 * guide.
 */
test.describe("First run", () => {
  test("a new visitor sees the demonstration, reads four cards, chooses Try it and reaches the guide", async ({
    page,
  }) => {
    await installFakeSpeech(page);
    await openApp(page);

    // Welcome shows the idea before anyone reads: the demonstration, and what to press.
    await expect(
      page.getByRole("img", {
        name: "Demonstration: four taps and two taps write HI, and Sounder says it",
      }),
    ).toBeVisible();
    await expect(page.getByTestId("welcome-prompt")).toBeVisible();
    await wait(page, 9000);
    await expect(page.locator(".scene__spoken-line")).toHaveText("Hi");

    // The first press only wakes the app. It is not keyed, and it shows the tour.
    await tap(page);
    await wait(page, 200);
    const progress = page.getByTestId("tour-progress");
    const headline = page.getByRole("heading", { level: 3 });
    await expect(progress).toHaveAttribute("aria-label", "1 of 4");
    await expect(headline).toHaveText("One button. A whole voice.");

    // Nothing advances on its own.
    await wait(page, 60_000);
    await expect(progress).toHaveAttribute("aria-label", "1 of 4");

    const headlines = [
      "Tap for a dot. Hold for a dash.",
      "Pause, and the letter appears.",
      "Hold longer for the menu.",
    ];
    for (const [i, expected] of headlines.entries()) {
      await tap(page);
      await wait(page, 200);
      await expect(progress).toHaveAttribute("aria-label", `${i + 2} of 4`);
      await expect(headline).toHaveText(expected);
    }

    // A tap on the last card shows the choices, with the guide highlighted first.
    await tap(page);
    await wait(page, 200);
    await expect(page.getByTestId("welcome-choices")).toBeVisible();
    await expect(highlightedScanLabel(page)).toHaveText("Try it: a one-minute guide");

    await hold(page);
    await wait(page, 200);
    await expect(page.getByTestId("learn")).toHaveAttribute("data-view", "guide");
    await expect(page.getByTestId("instruction")).toHaveText(
      "Make a dot: tap the switch and let go.",
    );
  });
});
