import { expect, test } from "@playwright/test";
import {
  highlightedScanLabel,
  hold,
  longHold,
  openApp,
  openFromMore,
  pauseClock,
  scanListTo,
  wait,
  wake,
} from "./helpers/switch";

/**
 * Settings with the switch alone (settings-and-learn Requirement 32.2): Space down and up only,
 * on the fake clock.
 */
test.describe("Settings with the switch alone", () => {
  test("High contrast chosen in Display applies at once and survives a reload", async ({
    page,
  }) => {
    await openApp(page);
    await wake(page);
    await openFromMore(page, "Settings");
    await expect(page.getByTestId("settings")).toBeVisible();
    await expect(highlightedScanLabel(page)).toHaveText("Input");

    await scanListTo(page, "Display");
    await hold(page);
    await expect(highlightedScanLabel(page)).toHaveText("Theme");
    await hold(page);
    await scanListTo(page, "High contrast");
    await hold(page);

    const root = page.locator("html");
    await expect(root).toHaveClass(/theme-high-contrast/);
    await expect(highlightedScanLabel(page)).toHaveText("Theme");
    await expect(
      page.locator('[data-highlighted="true"] [data-testid="scan-item-value"]'),
    ).toHaveText("High contrast");

    await page.reload();
    await pauseClock(page);
    await expect(root).toHaveClass(/theme-high-contrast/);
  });

  test("a number is stepped on its ruler, confirmed with a hold, and a long hold cancels", async ({
    page,
  }) => {
    await openApp(page);
    await wake(page);
    await openFromMore(page, "Settings");
    await scanListTo(page, "Display");
    await hold(page);
    await scanListTo(page, "Text size");
    await hold(page);
    await expect(page.getByTestId("number-editor")).toBeVisible();
    await expect(page.getByTestId("editor-value")).toHaveText("100 %");
    await expect(page.getByTestId("editor-range")).toHaveText("100 to 200 %");
    await expect(page.getByTestId("text-sample")).toHaveText("Sample: I would like some water.");

    await page.keyboard.down("Space");
    await page.clock.runFor(120);
    await page.keyboard.up("Space");
    await wait(page, 120);
    await expect(page.getByTestId("editor-value")).toHaveText("110 %");
    await hold(page);
    await expect(page.getByTestId("number-editor")).toHaveCount(0);
    await expect(
      page.locator('[data-highlighted="true"] [data-testid="scan-item-value"]'),
    ).toHaveText("110 %");

    // A long hold from the editor changes nothing.
    await hold(page);
    await longHold(page);
    await expect(
      page.locator('[data-highlighted="true"] [data-testid="scan-item-value"]'),
    ).toHaveText("110 %");
  });
});
