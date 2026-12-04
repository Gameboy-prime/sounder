import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { installFakeSpeech } from "./helpers/fake-speech";
import {
  animationsSettled,
  hold,
  longHold,
  openApp,
  openFromMore,
  scanTo,
  tap,
  wait,
} from "./helpers/switch";

/**
 * On a laptop (1280 by 800) the brass key is in the same place and the same size on every
 * screen, so it never moves when the screen changes. Compose is the reference. Every state is
 * reached with Space keydown and keyup only, on the fake clock.
 */
test.use({ viewport: { width: 1280, height: 800 } });

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The real brass key (not the small picture of it inside a demonstration). */
async function keyBox(page: Page): Promise<Box> {
  const box = await page.locator(".brass-key:not(.brass-key--picture)").boundingBox();
  if (!box) throw new Error("The brass key has no box on this screen");
  return box;
}

function expectSame(actual: Box, reference: Box, screen: string): void {
  for (const edge of ["x", "y", "width", "height"] as const) {
    expect(Math.abs(actual[edge] - reference[edge]), `${screen}: key ${edge}`).toBeLessThanOrEqual(
      1,
    );
  }
}

async function pageScrolls(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const root = document.documentElement;
    return root.scrollHeight > root.clientHeight || root.scrollWidth > root.clientWidth;
  });
}

test.describe("Desktop layout at 1280 by 800", () => {
  test("the key keeps the same position and size on every screen", async ({ page }) => {
    test.setTimeout(120_000);
    await installFakeSpeech(page);
    await openApp(page);

    // Welcome, then the tour and the choices, on a new device.
    await animationsSettled(page);
    const welcome = await keyBox(page);
    expect(await pageScrolls(page), "Welcome scrolls").toBe(false);
    await tap(page);
    await wait(page, 200);
    await animationsSettled(page);
    const tour = await keyBox(page);
    expect(await pageScrolls(page), "the tour scrolls").toBe(false);
    await hold(page);
    await wait(page, 200);
    const choices = await keyBox(page);
    // Try it is highlighted first; one tap reaches Start talking.
    await tap(page);
    await hold(page);
    await wait(page, 200);

    // Compose is the reference.
    await expect(page.getByTestId("compose")).toBeVisible();
    const compose = await keyBox(page);
    expect(await pageScrolls(page), "Compose scrolls").toBe(false);
    expect(compose.height).toBeGreaterThanOrEqual(280);
    expectSame(welcome, compose, "Welcome");
    expectSame(tour, compose, "the tour");
    expectSame(choices, compose, "the Welcome choices");

    // Every other screen is opened from Compose and left by a long hold.
    for (const label of ["How it works", "Settings", "Learn", "About"] as const) {
      await openFromMore(page, label);
      await wait(page, 200);
      expectSame(await keyBox(page), compose, label);
      await longHold(page);
      await wait(page, 200);
      await expect(page.getByTestId("compose")).toBeVisible();
    }

    // Phrases: the menu's own item.
    await longHold(page);
    await scanTo(page, "Phrases");
    await hold(page);
    await wait(page, 200);
    await expect(page.getByTestId("phrases")).toBeVisible();
    expectSame(await keyBox(page), compose, "Phrases");
  });
});
