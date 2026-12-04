import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { installFakeSpeech } from "./helpers/fake-speech";
import { layoutProblems } from "./helpers/layout";
import {
  animationsSettled,
  hold,
  keyLetters,
  longHold,
  openApp,
  scanTo,
  wait,
  wake,
} from "./helpers/switch";

/**
 * A long message and a long log entry take no room from the Morse tree and are not cut off.
 * Measured on the browser's own layout at 360 by 640 and 390 by 844, with the first-session
 * hints done, so the tree has the same room in every state compared. Every step is a Space
 * keydown and keyup on the fake clock.
 */

const PHONES = [
  { width: 360, height: 640 },
  { width: 390, height: 844 },
] as const;

/** Narrow letters, so the text is as short as a 40-character message can be: it still wraps. */
const MESSAGE_40 = "etetetetetetetetetetetetetetetetetetetet";
const ENTRY_28 = "etetetetetetetetetetetetetet";

/** The 28 px floor the design language sets for message text on a phone. */
const MESSAGE_FLOOR_PX = 28;

async function speakAndSettle(page: Page): Promise<void> {
  await longHold(page);
  await scanTo(page, "Speak");
  await hold(page);
  // The paper slip is done and the entry is on show.
  await wait(page, 6_000);
  await animationsSettled(page);
}

function measure(page: Page) {
  return page.evaluate(() => {
    const svg = document.querySelector<SVGSVGElement>('[data-testid="morse-tree"]');
    const message = document.querySelector<HTMLElement>('[data-testid="message"]');
    const text = document.querySelector<HTMLElement>('[data-testid="message-text"]');
    const entry = document.querySelector<HTMLElement>(".log__entry--latest");
    if (!svg || !message) throw new Error("Compose is not on screen");
    const box = svg.getBoundingClientRect();
    const viewBox = svg.viewBox.baseVal;
    const scale = Math.min(box.width / viewBox.width, box.height / viewBox.height);
    const smallestLetter = Math.min(
      ...[...svg.querySelectorAll('[data-testid="tree-node"] text')].map((letter) =>
        parseFloat(letter.getAttribute("font-size") ?? "99"),
      ),
    );
    return {
      treeLetterPx: smallestLetter * scale,
      messageHidden: message.scrollHeight - message.clientHeight,
      messageFontPx: text ? parseFloat(getComputedStyle(text).fontSize) : null,
      entryLines: entry
        ? Math.round(entry.offsetHeight / parseFloat(getComputedStyle(entry).lineHeight))
        : null,
      pageOverflow: document.documentElement.scrollHeight - innerHeight,
    };
  });
}

for (const { width, height } of PHONES) {
  test(`a 40-character message and a 28-character log entry keep the tree and stay whole at ${width} by ${height}`, async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await page.setViewportSize({ width, height });
    await installFakeSpeech(page);
    await openApp(page);
    await wake(page);

    // Two short messages first: the first-session hints are done after them.
    await keyLetters(page, "e");
    await speakAndSettle(page);
    await keyLetters(page, "e");
    await speakAndSettle(page);
    const short = await measure(page);

    await keyLetters(page, ENTRY_28);
    await speakAndSettle(page);
    const longEntry = await measure(page);
    expect(longEntry.entryLines, "the 28-character entry is on one line").toBe(1);
    expect(longEntry.treeLetterPx).toBeGreaterThanOrEqual(short.treeLetterPx - 0.05);

    await keyLetters(page, MESSAGE_40);
    await animationsSettled(page);
    const longBoth = await measure(page);
    expect(
      longBoth.messageHidden,
      "no part of the 40-character message is hidden",
    ).toBeLessThanOrEqual(1);
    expect(longBoth.messageFontPx).toBeGreaterThanOrEqual(MESSAGE_FLOOR_PX);
    expect(longBoth.treeLetterPx).toBeGreaterThanOrEqual(short.treeLetterPx - 0.05);
    expect(longBoth.pageOverflow).toBeLessThanOrEqual(0);
    expect(await layoutProblems(page)).toEqual([]);
  });
}
