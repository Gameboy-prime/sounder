import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { installFakeSpeech } from "./helpers/fake-speech";
import { PRESS, keyLetters, openApp, wait, wake } from "./helpers/switch";

/**
 * An idle Sounder holds no animation frame. A frame loop that never settles costs CPU for the
 * whole life of the page and slows every test that resumes real timers (the axe scans), so the
 * count of frames requested during a second of idle fake time is pinned here.
 */

/** Counts `requestAnimationFrame` calls made from now on. Installed after the fake clock. */
async function countFrames(page: Page): Promise<void> {
  await page.evaluate(() => {
    const counted = window as unknown as { __frames: number };
    counted.__frames = 0;
    const original = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (callback) => {
      counted.__frames++;
      return original(callback);
    };
  });
}

async function framesRequested(page: Page): Promise<number> {
  return page.evaluate(() => (window as unknown as { __frames: number }).__frames);
}

test.describe("Idle frames", () => {
  test("Compose requests no animation frame in the second after a committed letter", async ({
    page,
  }) => {
    await installFakeSpeech(page);
    await openApp(page);
    await wake(page);
    await keyLetters(page, "HI");
    await wait(page, PRESS.wordPause);
    await countFrames(page);
    await wait(page, 1000);
    expect(await framesRequested(page)).toBe(0);
  });
});
