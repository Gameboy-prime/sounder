import { expect, test } from "@playwright/test";
import { highlightedScanLabel, hold, longHold, openApp, tap, wait } from "./helpers/switch";

/**
 * Moving through the tour with the three gestures only: a hold skips to the choices, a long
 * hold goes back one card and, from the first card, to Welcome.
 */
test.describe("The tour", () => {
  test("a hold on the first card skips to the choices", async ({ page }) => {
    await openApp(page);
    await tap(page);
    await wait(page, 200);
    await expect(page.getByTestId("tour")).toBeVisible();
    await expect(page.getByTestId("tour-progress")).toHaveAttribute("aria-label", "1 of 4");

    await hold(page);
    await wait(page, 200);
    await expect(page.getByTestId("welcome-choices")).toBeVisible();
    await expect(highlightedScanLabel(page)).toHaveText("Try it: a one-minute guide");
  });

  test("a long hold goes back one card at a time, and from the first card to Welcome", async ({
    page,
  }) => {
    await openApp(page);
    await tap(page);
    await wait(page, 200);
    await tap(page);
    await wait(page, 200);
    await tap(page);
    await wait(page, 200);
    await expect(page.getByTestId("tour-progress")).toHaveAttribute("aria-label", "3 of 4");

    await longHold(page);
    await wait(page, 200);
    await expect(page.getByTestId("tour-progress")).toHaveAttribute("aria-label", "2 of 4");
    await longHold(page);
    await wait(page, 200);
    await longHold(page);
    await wait(page, 200);
    await expect(page.getByTestId("welcome-screen")).toBeVisible();
    await expect(page.getByTestId("tour")).toHaveCount(0);
  });

  test("Back on the choices returns to the last card, and Show the tour again to the first", async ({
    page,
  }) => {
    await openApp(page);
    await tap(page);
    await wait(page, 200);
    await hold(page);
    await wait(page, 200);
    await longHold(page);
    await wait(page, 200);
    await expect(page.getByTestId("tour-progress")).toHaveAttribute("aria-label", "4 of 4");

    await hold(page);
    await wait(page, 200);
    await tap(page);
    await tap(page);
    await expect(highlightedScanLabel(page)).toHaveText("Show the tour again");
    await hold(page);
    await wait(page, 200);
    await expect(page.getByTestId("tour-progress")).toHaveAttribute("aria-label", "1 of 4");
  });
});
