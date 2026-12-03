import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { installFakeSpeech } from "./helpers/fake-speech";
import { keyLetters, longHold, openApp, wake } from "./helpers/switch";

test.describe("Compose: accessibility and layout", () => {
  test.beforeEach(async ({ page }) => {
    await installFakeSpeech(page);
    await openApp(page);
    await wake(page);
  });

  test("has no axe violations with the menu closed", async ({ page }) => {
    await keyLetters(page, "HI");
    await page.clock.resume(); // axe uses timers
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  });

  test("has no axe violations with the menu open", async ({ page }) => {
    await longHold(page);
    await expect(page.getByTestId("action-menu")).toBeVisible();
    await page.clock.resume(); // axe uses timers
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  });

  test("has no axe violations with suggestions shown", async ({ page }) => {
    await keyLetters(page, "TH");
    await expect(page.locator('[data-testid="suggestion-pill"]')).toHaveCount(3);
    await page.clock.resume(); // axe uses timers
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  });

  test("has no axe violations with the menu open over suggestion items", async ({ page }) => {
    await keyLetters(page, "TH");
    await longHold(page);
    await expect(page.locator('[data-testid="menu-item"]').first()).toHaveAttribute(
      "id",
      "menu-item-suggestion-0",
    );
    // Three suggestions, then the nine menu items (Phrases and Alarm added by phrases-and-alarm,
    // More by settings-and-learn; was 11).
    await expect(page.locator('[data-testid="menu-item"]')).toHaveCount(12);
    await page.clock.resume(); // axe uses timers
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  });

  test("fits 360 by 640 with no scrolling and a key of at least a third of the height", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    const fits = await page.evaluate(() => {
      const root = document.documentElement;
      const compose = document.querySelector('[data-testid="compose"]') as HTMLElement;
      return {
        pageScroll: root.scrollHeight - root.clientHeight,
        composeScroll: compose.scrollHeight - compose.clientHeight,
        horizontal: root.scrollWidth - root.clientWidth,
      };
    });
    expect(fits.pageScroll).toBeLessThanOrEqual(0);
    expect(fits.composeScroll).toBeLessThanOrEqual(0);
    expect(fits.horizontal).toBeLessThanOrEqual(0);
    const key = await page.getByRole("button", { name: /^Key/ }).boundingBox();
    expect(key?.height ?? 0).toBeGreaterThanOrEqual(640 / 3 - 1);
    for (const testId of ["log", "message", "morse-tree", "tape", "status"]) {
      const box = await page.getByTestId(testId).boundingBox();
      expect(box?.height ?? 0, testId).toBeGreaterThan(10);
    }
  });

  test("on a wide screen the key is at least 280 px tall and the tree sits in a right column beside the log", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const key = await page.getByRole("button", { name: /^Key/ }).boundingBox();
    expect(key?.height ?? 0).toBeGreaterThanOrEqual(280);
    expect(key?.width ?? 0).toBeGreaterThanOrEqual(500);
    const log = await page.getByTestId("log").boundingBox();
    const tree = await page.getByTestId("morse-tree").boundingBox();
    const header = await page.locator(".compose__header").boundingBox();
    // The tree and the header share a top edge, and the tree is to the right of the log.
    expect(Math.abs((header?.y ?? 0) - (tree?.y ?? 0))).toBeLessThan(40);
    expect(tree?.x ?? 0).toBeGreaterThan((log?.x ?? 0) + (log?.width ?? 0) - 5);
  });
});

test.describe("Compose: reduced motion", () => {
  test("steps the tape and the meter instead of gliding", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await installFakeSpeech(page);
    await openApp(page);
    await wake(page);
    await page.keyboard.down("Space");
    await page.clock.runFor(120);
    await expect(page.getByTestId("compose")).toHaveClass(/reduced-motion/);
    await page.keyboard.up("Space");
    await expect(page.getByTestId("tape")).toHaveClass(/tape--steps/);
    const animation = await page
      .locator(".tape__group")
      .first()
      .evaluate((el) => getComputedStyle(el).animationName);
    expect(animation).toBe("none");
  });
});
