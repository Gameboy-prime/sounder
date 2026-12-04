import type { Element } from "../../engine";

/**
 * Where everything on the paper tape goes, as plain numbers.
 *
 * The tape rule is the spacing of Morse itself, one unit between the elements of a letter,
 * three between letters and seven between words, with a dot one element wide and a dash a
 * little under three. Every position is in px from the print head, so the newest letter is
 * centred on the head (0) and older ones lie to its left. The marks and labels never overlap
 * and each label is centred under its own marks, whatever its width.
 *
 * Pure: no React and no DOM. The sizes here are the ones in `.tape` in compose.css, and a test
 * keeps the two in step.
 */

/** The sizes of one tape, in px. */
export interface TapeMetrics {
  readonly dotWidth: number;
  readonly dashWidth: number;
  /** The gap between the elements of one letter: one unit. */
  readonly elementGap: number;
  /** The gap between letters: three units. */
  readonly letterGap: number;
  /** The gap between words: seven units. */
  readonly wordGap: number;
  /** The width a letter label takes at least, so a short code under a wide label still has room. */
  readonly labelWidth: number;
}

const UNIT = 6;

export const TAPE_METRICS: TapeMetrics = {
  dotWidth: 9,
  dashWidth: 22,
  elementGap: UNIT,
  letterGap: 3 * UNIT,
  wordGap: 7 * UNIT,
  labelWidth: 14,
};

/** A letter on the tape, as the layout needs it. */
export interface TapeLetter {
  readonly elements: readonly Element[];
  /** True when a word space came between this letter and the one before it. */
  readonly startsWord: boolean;
  /**
   * The label's real width in px, as the browser drew it. A long label ("delete word") makes
   * the letter's box wider than its marks so it never touches its neighbours. Missing means
   * the label is no wider than the minimum.
   */
  readonly labelWidth?: number;
}

interface PlacedMark {
  readonly element: Element;
  /** Left edge, in px from the print head. */
  readonly left: number;
  readonly width: number;
}

export interface PlacedLetter {
  /** Left edge of the letter's box, in px from the print head. */
  readonly left: number;
  readonly width: number;
  readonly marks: readonly PlacedMark[];
  /** The centre of the label, which is the centre of the marks. */
  readonly labelCentre: number;
}

function markWidth(element: Element, metrics: TapeMetrics): number {
  return element === "dot" ? metrics.dotWidth : metrics.dashWidth;
}

function placeMarks(
  elements: readonly Element[],
  left: number,
  metrics: TapeMetrics,
): { marks: PlacedMark[]; span: number } {
  const marks: PlacedMark[] = [];
  let x = left;
  for (const element of elements) {
    const width = markWidth(element, metrics);
    marks.push({ element, left: x, width });
    x += width + metrics.elementGap;
  }
  return { marks, span: Math.max(0, x - metrics.elementGap - left) };
}

/**
 * Places the letters, oldest first in and out. The newest is centred on the head; each older
 * one sits a letter gap to its left, or a word gap when a space came after it.
 */
export function layoutTape(
  letters: readonly TapeLetter[],
  metrics: TapeMetrics = TAPE_METRICS,
): PlacedLetter[] {
  const placed: PlacedLetter[] = [];
  let rightEdge = 0;
  for (let i = letters.length - 1; i >= 0; i--) {
    const letter = letters[i];
    if (!letter) continue;
    const spanOnly = placeMarks(letter.elements, 0, metrics).span;
    const width = Math.max(spanOnly, metrics.labelWidth, letter.labelWidth ?? 0);
    const left = i === letters.length - 1 ? -width / 2 : rightEdge - width;
    const { marks } = placeMarks(letter.elements, left + (width - spanOnly) / 2, metrics);
    placed.unshift({ left, width, marks, labelCentre: left + width / 2 });
    rightEdge = left - (letter.startsWord ? metrics.wordGap : metrics.letterGap);
  }
  return placed;
}
