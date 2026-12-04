import { expect, test } from "@playwright/test";
import { installFakeSpeech } from "./helpers/fake-speech";
import { layoutProblems } from "./helpers/layout";
import {
  animationsSettled,
  hold,
  keyLetters,
  longHold,
  openApp,
  openFromMore,
  scanListTo,
  tap,
  wait,
} from "./helpers/switch";

/**
 * On a phone the content column never overlaps, or slides under, the controls (status line,
 * hold meter, key) or the header, and no text is cut off. Checked on the browser's own
 * measurements at 390 by 844 and at the small 360 by 640, on every first-minute screen and on
 * Settings, a lesson and About. Every screen is reached with Space keydown and keyup only, on
 * the fake clock. The check itself is in helpers/layout.ts.
 */

const PHONES = [
  { width: 390, height: 844 },
  { width: 360, height: 640 },
] as const;

/** Longer than the longest picture's play time, so each rests on its complete frame. */
const SCENE_SETTLED_MS = 13_000;

for (const { width, height } of PHONES) {
  test(`the press line and the gesture line on the key stay on one line each at ${width} by ${height}`, async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const oneLine = async (screen: string) => {
      await animationsSettled(page);
      const lines = await page.locator(".brass-key__press, .brass-key__hint").evaluateAll((els) =>
        els.map((el) => {
          const style = getComputedStyle(el);
          return {
            text: el.textContent ?? "",
            lines: Math.round(el.getBoundingClientRect().height / parseFloat(style.lineHeight)),
            clipped: el.scrollWidth > el.clientWidth + 1,
          };
        }),
      );
      expect(lines.length, `${screen}: the key shows both lines`).toBe(2);
      for (const line of lines) {
        expect(line, `${screen}: "${line.text}"`).toMatchObject({ lines: 1, clipped: false });
      }
    };

    await page.setViewportSize({ width, height });
    await installFakeSpeech(page);
    await openApp(page);
    await tap(page);
    await wait(page, 200);
    await oneLine("the tour");
    await hold(page);
    await wait(page, 200);
    await scanListTo(page, "Start talking", 6);
    await hold(page);
    await wait(page, 200);
    await oneLine("Compose");
    await openFromMore(page, "Settings");
    await oneLine("Settings");
    await scanListTo(page, "Display");
    await hold(page);
    await scanListTo(page, "Text size");
    await hold(page);
    await oneLine("the number editor");
  });
}

for (const { width, height } of PHONES) {
  test(`the Welcome tape's caption is one line inside the tape at ${width} by ${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await openApp(page);
    await animationsSettled(page);
    const caption = await page.locator(".welcome-screen .scene .tape").evaluate((tape) => {
      const empty = tape.querySelector(".tape__empty");
      if (!empty) return null;
      const box = tape.getBoundingClientRect();
      const text = empty.getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(empty);
      const lines = new Set([...range.getClientRects()].map((rect) => Math.round(rect.top)));
      return {
        lines: lines.size,
        insideTape: text.left >= box.left && text.right <= box.right && text.bottom <= box.bottom,
        // The sentence's own box is within the tape with room under the text.
        clearOfEdge: range.getBoundingClientRect().bottom <= box.bottom - 2,
        tapeHeight: box.height,
      };
    });
    expect(caption, "the tape shows its caption before anything is keyed").not.toBeNull();
    expect(caption).toMatchObject({ lines: 1, insideTape: true, clearOfEdge: true });
    // The caption fits the tape as it is: the short phone's tape stays 48 px.
    if (height === 640) expect(caption?.tapeHeight).toBe(48);
  });
}

for (const { width, height } of PHONES) {
  test(`no screen overlaps its controls or cuts off text at ${width} by ${height}`, async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const found: string[] = [];
    const labelSizes = new Map<string, string>();
    const noteLabelSize = async (screen: string) => {
      const size = await page
        .locator(
          '[data-testid="scan-item"][data-highlighted="true"] [data-testid="scan-item-label"]',
        )
        .evaluate((label) => getComputedStyle(label).fontSize);
      labelSizes.set(screen, size);
    };
    const check = async (screen: string, options: { wholeList?: boolean } = {}) => {
      await animationsSettled(page);
      for (const problem of await layoutProblems(page, options))
        found.push(`${screen}: ${problem}`);
    };

    await page.setViewportSize({ width, height });
    await installFakeSpeech(page);
    await openApp(page);

    await wait(page, SCENE_SETTLED_MS - 4_000);
    await check("Welcome");

    await tap(page);
    for (const card of [1, 2, 3, 4]) {
      await wait(page, SCENE_SETTLED_MS);
      await check(`Tour card ${card}`);
      if (card < 4) await tap(page);
    }

    await tap(page);
    await wait(page, 200);
    // Four short rows: the operator sees all of them at once, Back included.
    await check("Welcome choices", { wholeList: true });
    await noteLabelSize("Welcome choices");
    await scanListTo(page, "Start talking", 6);
    await hold(page);
    await wait(page, 200);

    await check("Compose, first session");
    await keyLetters(page, "H");
    await check("Compose, with a hint");

    await openFromMore(page, "Settings");
    await check("Settings");
    await noteLabelSize("Settings");
    await longHold(page);
    await wait(page, 200);

    await openFromMore(page, "Learn");
    await check("Learn, lesson list");
    await noteLabelSize("Learn, lesson list");
    await scanListTo(page, "Lesson 1");
    await hold(page);
    await check("Learn, a lesson");
    await longHold(page);
    await longHold(page);
    await wait(page, 200);

    await openFromMore(page, "About");
    await check("About");

    expect(found).toEqual([]);
    // Rows of every scan list share one type scale, so the choices match Settings and lessons.
    expect(new Set(labelSizes.values()).size, JSON.stringify([...labelSizes])).toBe(1);
  });
}
