import { encode } from "../../engine";
import type { Element } from "../../engine";

export const DOT_RADIUS = 2.5;
export const BAR_WIDTH = 10;
export const MARK_HEIGHT = 5;
const ELEMENT_GAP = 5;
const LETTER_GAP = 14;

export interface Mark {
  readonly element: Element;
  /** Left edge of the mark. */
  readonly x: number;
}

/**
 * Lays a word out as one row of dots and bars, using the engine's own code table. Pure:
 * it only turns codes into positions, so the Welcome screen can draw them.
 */
export function layoutMorseWord(word: string): { marks: readonly Mark[]; width: number } {
  const marks: Mark[] = [];
  let x = 0;
  [...word].forEach((char, letterIndex) => {
    if (letterIndex > 0) x += LETTER_GAP - ELEMENT_GAP;
    for (const element of encode(char)[0] ?? []) {
      marks.push({ element, x });
      x += (element === "dot" ? DOT_RADIUS * 2 : BAR_WIDTH) + ELEMENT_GAP;
    }
  });
  return { marks, width: Math.max(0, x - ELEMENT_GAP) };
}
