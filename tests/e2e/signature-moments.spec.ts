import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { installFakeSpeech } from "./helpers/fake-speech";
import type { TestTheme } from "./helpers/switch";
import {
  animationsSettled,
  hold,
  keyLetters,
  longHold,
  openApp,
  scanTo,
  setTheme,
  tap,
  wait,
  wake,
} from "./helpers/switch";

/**
 * The three signature moments, driven with Space keydown and keyup only on the fake clock: the
 * ink stamp on the newest tape letter, the paper slip from the message line, and the lamp glow
 * behind the lit tree path. Each is present with motion, absent under reduced motion, and the
 * glow is absent in High contrast. Compose stays free of axe violations once a moment has ended.
 */

const returningDevice = (page: Page) =>
  page.addInitScript(() =>
    localStorage.setItem("sounder:v1:welcome", JSON.stringify({ version: 1, chosen: "start" })),
  );

async function toCompose(page: Page): Promise<void> {
  await installFakeSpeech(page);
  await returningDevice(page);
  await openApp(page);
  await wake(page);
  await expect(page.getByTestId("compose")).toBeVisible();
}

/** Keys "E", opens the menu and chooses Speak. */
async function keyAndSpeak(page: Page): Promise<void> {
  await keyLetters(page, "E");
  await longHold(page);
  await scanTo(page, "Speak");
  await hold(page);
}

const glowShown = (page: Page) =>
  page
    .getByTestId("tree-glows")
    .evaluate((glows) => getComputedStyle(glows).display !== "none" && glows.childElementCount > 0);

test.describe("with motion", () => {
  test("a printed letter is stamped, and only the newest", async ({ page }) => {
    await toCompose(page);
    await keyLetters(page, "E");
    await expect(page.locator(".tape__group.ink-stamp")).toHaveCount(1);
    await keyLetters(page, "T");
    await expect(page.locator(".tape__group.ink-stamp")).toHaveCount(1);
    await expect(page.locator(".tape__group")).toHaveCount(2);
    await expect(page.locator(".tape__group").last()).toHaveClass(/ink-stamp/);
  });

  test("a spoken message adds one paper slip, which removes itself", async ({ page }) => {
    await toCompose(page);
    await keyAndSpeak(page);
    await expect(page.getByTestId("log-entry")).toHaveText("E");
    await expect(page.getByTestId("paper-slip")).toHaveCount(1);
    await expect(page.getByTestId("paper-slip")).toHaveText("E");
    // The slip animates in real time and leaves on its own end event.
    await expect(page.getByTestId("paper-slip")).toHaveCount(0);
    await expect(page.getByTestId("log-entry")).toHaveText("E");
  });

  for (const theme of ["telegraph", "paper"] as const) {
    test(`the lit path glows in ${theme}`, async ({ page }) => {
      await toCompose(page);
      await setTheme(page, theme);
      await tap(page);
      await expect(page.locator('[data-testid="tree-node"][data-lit="true"]').nth(1)).toBeVisible();
      expect(await glowShown(page)).toBe(true);
    });
  }

  test("the lit path has no glow in High contrast", async ({ page }) => {
    await toCompose(page);
    await setTheme(page, "high-contrast");
    await tap(page);
    await expect(page.locator('[data-testid="tree-node"][data-lit="true"]').nth(1)).toBeVisible();
    expect(await glowShown(page)).toBe(false);
  });
});

test.describe("with reduced motion", () => {
  test.use({ colorScheme: "dark", reducedMotion: "reduce" });

  test("no stamp, slip or glow is drawn or running", async ({ page }) => {
    await toCompose(page);
    await expect(page.locator("html")).toHaveClass(/motion-reduced/);
    await tap(page);
    await expect(page.locator('[data-testid="tree-node"][data-lit="true"]').nth(1)).toBeVisible();
    expect(await glowShown(page)).toBe(false);
    await wait(page, 1500);

    await keyAndSpeak(page);
    // The dot above also committed an E, so the message spoken holds two.
    await expect(page.getByTestId("log-entry")).toContainText("E");
    await expect(page.locator(".ink-stamp")).toHaveCount(0);
    await expect(page.getByTestId("paper-slip")).toHaveCount(0);
    const running = await page.evaluate(
      () => document.getAnimations().filter((a) => a.playState === "running").length,
    );
    expect(running).toBe(0);
  });
});

/** Axe with colour contrast, on a page whose finite animations have ended. */
async function axeViolations(page: Page) {
  await animationsSettled(page);
  await page.clock.resume(); // axe uses timers
  return (
    await new AxeBuilder({ page })
      .options({ rules: { "color-contrast": { enabled: true } } })
      .analyze()
  ).violations;
}

const THEMES: readonly TestTheme[] = ["telegraph", "high-contrast", "paper"];

for (const theme of THEMES) {
  test.describe(`Compose in ${theme} once a moment has finished`, () => {
    test("is clean with motion", async ({ page }) => {
      await toCompose(page);
      await setTheme(page, theme);
      await keyAndSpeak(page);
      await expect(page.getByTestId("paper-slip")).toHaveCount(0);
      await keyLetters(page, "T");
      expect(await axeViolations(page)).toEqual([]);
    });
  });

  test.describe(`Compose in ${theme} with reduced motion`, () => {
    test.use({ colorScheme: "dark", reducedMotion: "reduce" });

    test("is clean", async ({ page }) => {
      await toCompose(page);
      await setTheme(page, theme);
      await keyAndSpeak(page);
      await keyLetters(page, "T");
      expect(await axeViolations(page)).toEqual([]);
    });
  });
}
