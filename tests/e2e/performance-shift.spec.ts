import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { installFakeSpeech } from "./helpers/fake-speech";
import { keyLetters, longHold, openApp, wait, wake } from "./helpers/switch";

/**
 * Compose stays still: keying a word, the suggestions arriving and the menu opening and closing
 * add up to a Layout_Shift_Total under 0.02. Chromium only (the Layout Instability API), on the
 * production build in the perf project, with the switch's Space key and the fake clock.
 *
 * Every `layout-shift` entry is summed, including those Chromium marks `hadRecentInput`. A press
 * is an input, and the browser would otherwise leave out every shift that follows one, so a keyed
 * test would measure nothing.
 */

const BUDGET = 0.02;

interface ShiftWindow {
  __shift: { value: number; sources: string[] }[];
}

const SIZES = [
  { name: "phone", width: 390, height: 844 },
  { name: "laptop", width: 1280, height: 800 },
] as const;

/** Watches layout shifts from before the first paint, so none is missed. */
async function watchLayoutShifts(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as ShiftWindow;
    w.__shift = [];
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        const shift = entry as PerformanceEntry & {
          value: number;
          sources?: { node: Node | null }[];
        };
        const sources = (shift.sources ?? []).map((source) => {
          const node = source.node;
          return node instanceof Element
            ? `${node.tagName.toLowerCase()}.${(node.getAttribute("class") ?? "").split(" ")[0]}`
            : "unknown";
        });
        w.__shift.push({ value: shift.value, sources });
      }
    }).observe({ type: "layout-shift", buffered: true });
  });
}

async function readShifts(page: Page): Promise<{ total: number; sources: string[] }> {
  const entries = await page.evaluate(() => (window as unknown as ShiftWindow).__shift);
  return {
    total: entries.reduce((sum, entry) => sum + entry.value, 0),
    sources: entries.flatMap((entry) => entry.sources),
  };
}

async function wordListReady(page: Page): Promise<void> {
  // The index is built one step per animation frame; frames advance with the fake clock.
  for (let i = 0; i < 40; i++) {
    if ((await page.getByTestId("compose").getAttribute("data-word-list")) === "ready") return;
    await wait(page, 50);
  }
  await expect(page.getByTestId("compose")).toHaveAttribute("data-word-list", "ready");
}

test.describe("Compose: layout shift", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "Layout shift needs Chromium");

  for (const size of SIZES) {
    test(`keying a word and opening the menu shifts nothing at ${size.width} by ${size.height}`, async ({
      page,
    }, testInfo) => {
      await page.setViewportSize({ width: size.width, height: size.height });
      await installFakeSpeech(page);
      // A returning operator, so the waking press opens Compose.
      await page.addInitScript(() =>
        localStorage.setItem("sounder:v1:welcome", JSON.stringify({ version: 1, chosen: "start" })),
      );
      await watchLayoutShifts(page);
      await openApp(page);
      await wake(page);
      await wordListReady(page);

      // Four letters of a longer word, so the strip still has completions to show.
      await keyLetters(page, "NURS");
      await expect(
        page.locator('[data-testid="suggestion-pill"]:not([hidden])').first(),
      ).toBeVisible();
      await longHold(page);
      await expect(page.getByTestId("action-menu")).toBeVisible();
      await longHold(page);
      await expect(page.getByTestId("action-menu")).toHaveCount(0);
      await wait(page, 500);

      const { total, sources } = await readShifts(page);
      testInfo.annotations.push({ type: "layout-shift-total", description: total.toFixed(4) });
      console.log(
        `Layout_Shift_Total at ${size.name} ${size.width}x${size.height}: ${total.toFixed(4)} ${sources.join(",")}`,
      );
      expect(total).toBeLessThan(BUDGET);
    });
  }
});
