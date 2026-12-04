import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { installFakeSpeech } from "./helpers/fake-speech";
import { keyLetters, keyPattern, openApp, tap, wait, wake } from "./helpers/switch";

/**
 * The paper tape's labels: a command keyed as Morse is named under its marks, long labels never
 * touch their neighbours, and the print head's bottom notch never touches a label. Measured on
 * the browser's own boxes at the phone sizes and on a laptop. Every state is reached with Space
 * keydown and keyup only, on the fake clock.
 */

const SIZES = [
  { width: 390, height: 844 },
  { width: 360, height: 640 },
  { width: 1280, height: 800 },
] as const;

/** Longer than the longest picture's play time, so each rests on its complete frame. */
const SCENE_SETTLED_MS = 13_000;

/** What is wrong with the visible tapes: a label touching the bottom notch or another label. */
async function tapeProblems(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const found: string[] = [];
    for (const tape of document.querySelectorAll<HTMLElement>('[data-testid="tape"]')) {
      const box = tape.getBoundingClientRect();
      if (box.width === 0) continue;
      const head = tape.querySelector('[data-testid="tape-head"]');
      if (!head) continue;
      const notch = Number.parseFloat(getComputedStyle(head, "::after").borderBottomWidth);
      const notchTop = box.bottom - notch;
      let before: DOMRect | null = null;
      for (const label of tape.querySelectorAll('[data-testid="tape-letter"]')) {
        const rect = label.getBoundingClientRect();
        const name = label.textContent || "an empty label";
        if (rect.bottom > notchTop)
          found.push(`${name} ends at ${rect.bottom}, below the notch top ${notchTop}`);
        if (before && rect.width > 0 && before.right > rect.left)
          found.push(`${name} overlaps the label before it by ${before.right - rect.left}px`);
        if (rect.width > 0) before = rect;
      }
    }
    return found;
  });
}

for (const { width, height } of SIZES) {
  test.describe(`at ${width} by ${height}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width, height });
      await installFakeSpeech(page);
      await openApp(page);
    });

    test("Welcome's demonstration keeps its labels clear of the head's notch", async ({ page }) => {
      await wait(page, SCENE_SETTLED_MS - 4_000);
      expect(await tapeProblems(page)).toEqual([]);
    });

    test("tour card 3 keeps its labels clear of the head's notch", async ({ page }) => {
      test.setTimeout(60_000);
      await wait(page, 1_000);
      await tap(page);
      await wait(page, SCENE_SETTLED_MS);
      await tap(page);
      await wait(page, SCENE_SETTLED_MS);
      await tap(page);
      await wait(page, SCENE_SETTLED_MS);
      await expect(page.getByTestId("tour")).toBeVisible();
      expect(await tapeProblems(page)).toEqual([]);
    });

    test("Compose names keyed commands under their marks and keeps every label clear", async ({
      page,
    }) => {
      test.setTimeout(60_000);
      await wake(page);
      await keyLetters(page, "E");
      await keyPattern(page, "..--");
      await keyPattern(page, "---.");
      await expect(page.getByTestId("tape-letter")).toHaveText(["E", "space", "delete word"]);
      expect(await tapeProblems(page)).toEqual([]);
    });
  });
}
