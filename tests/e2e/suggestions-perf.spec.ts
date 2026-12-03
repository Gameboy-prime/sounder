import { expect, test } from "@playwright/test";
import { installFakeSpeech } from "./helpers/fake-speech";

/**
 * The word-list index is built in steps, one per animation frame, so no main-thread task runs
 * longer than 50 ms (suggestions-and-shorthand Requirement 11.2). Chromium only: CPU
 * throttling and long-task timing come from the DevTools protocol. Real clock, so frames run.
 * The only input is the Space key.
 *
 * The word-list chunk is held back until the Compose screen has rendered and settled, so the
 * measured window holds the chunk's evaluation, the index build and the "ready" render, and
 * not the first render of the screen. The spec runs in its own Playwright project after all
 * other tests (playwright.config.ts), because parallel browsers competing for the CPU made
 * an ordinary re-render exceed 50 ms at 4x throttling.
 */
test.describe("Suggestions: building the word index", () => {
  test("adds no long task over 50 ms at 4x CPU throttling", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "CPU throttling needs the Chromium DevTools protocol");
    let release: () => void = () => {};
    const released = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route("**/word-list*", async (route) => {
      await released;
      await route.continue();
    });
    await installFakeSpeech(page);
    // A returning operator, so the waking press opens Compose (settings-and-learn Requirement 23.4).
    await page.addInitScript(() =>
      localStorage.setItem("sounder:v1:welcome", JSON.stringify({ version: 1, chosen: "start" })),
    );
    await page.goto("./");
    await expect(page.getByRole("heading", { name: "Sounder" })).toBeVisible();

    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });

    // Wake the app with the switch. The Compose screen renders and asks for the word list.
    await page.keyboard.down("Space");
    await page.keyboard.up("Space");
    await expect(page.getByTestId("compose")).toHaveAttribute("data-word-list", "loading");
    // Let the first render's work finish: two animation frames.
    await page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
    await page.evaluate(() => {
      const w = window as unknown as { __longTasks: number[] };
      w.__longTasks = [];
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) w.__longTasks.push(entry.duration);
      }).observe({ type: "longtask" });
    });
    release();

    await expect(page.getByTestId("compose")).toHaveAttribute("data-word-list", "ready", {
      timeout: 20_000,
    });
    const longTasks = await page.evaluate(
      () => (window as unknown as { __longTasks: number[] }).__longTasks,
    );
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
    expect(longTasks.filter((d) => d > 50)).toEqual([]);
  });
});
