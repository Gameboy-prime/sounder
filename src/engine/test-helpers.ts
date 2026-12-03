/**
 * Shared generators and event builders for the engine's property tests.
 * Imported only by *.test.ts files; never by production code.
 *
 * An "operator" is a person with their own rhythm: dots of length d, dashes of
 * length D, each press jittered by up to 15 percent, and a starting unit that
 * may be far from their real rhythm.
 */

import * as fc from "fast-check";
import { encode } from "./codec.js";
import type { Element, KeyerEvent, TimingConfig } from "./types.js";

export interface Operator {
  /** The operator's dot length in ms. */
  readonly d: number;
  /** The operator's dash length in ms (between 2.2 d and 4.5 d). */
  readonly D: number;
  /** The unit the engine starts with, in range, with 1.15 D below its long hold. */
  readonly startUnit: number;
}

/** Maximum press jitter as a fraction of the ideal length. */
export const JITTER = 0.15;

/**
 * Operators with d in [60, 600], D in [2.2 d, 4.5 d], and any starting unit in
 * [60, 1200] such that the slowest dash (1.15 D) is shorter than the long-hold
 * threshold in force at the start (7 units by default).
 */
export const operatorArb: fc.Arbitrary<Operator> = fc
  .record({
    d: fc.double({ min: 60, max: 600, noNaN: true }),
    ratio: fc.oneof(
      fc.double({ min: 2.2, max: 4.5, noNaN: true }),
      fc.constantFrom(2.2, 4.5),
    ),
    startFraction: fc.double({ min: 0, max: 1, noNaN: true }),
  })
  .map(({ d, ratio, startFraction }) => {
    const D = d * ratio;
    const lowest = Math.max(60, Math.floor((1.15 * D) / 7) + 1);
    const startUnit = Math.round(lowest + startFraction * (1200 - lowest));
    return { d, D, startUnit };
  });

/**
 * A stream of values in [-1, 1] that tests consume one at a time. Half the
 * values sit on the extremes, because worst cases (every dot 15 percent long,
 * every dash 15 percent short) are what the properties must survive.
 */
export const noiseArb = (length: number): fc.Arbitrary<number[]> =>
  fc.array(
    fc.oneof(
      fc.double({ min: -1, max: 1, noNaN: true }),
      fc.constantFrom(-1, 1),
    ),
    { minLength: length, maxLength: length },
  );

export interface Cursor {
  /** A press of the given ideal length, jittered by up to 15 percent. */
  press(ideal: number): number;
  /** A value in [0, 1]. */
  unit(): number;
}

/** Consume a noise stream in order, wrapping round if it runs out. */
export function makeCursor(values: readonly number[]): Cursor {
  let index = 0;
  const next = (): number => {
    const value = values[index % values.length] ?? 0;
    index += 1;
    return value;
  };
  return {
    press: (ideal) => ideal * (1 + JITTER * next()),
    unit: () => (next() + 1) / 2,
  };
}

/**
 * Warm-up presses in the operator's rhythm: `dots` dots and `dashes` dashes,
 * interleaved, separated by short gaps.
 */
export function warmUpEvents(
  op: Operator,
  dots: number,
  dashes: number,
  cursor: Cursor,
): KeyerEvent[] {
  const kinds: Element[] = [];
  let dotsLeft = dots;
  let dashesLeft = dashes;
  while (dotsLeft > 0 || dashesLeft > 0) {
    if (dotsLeft > 0) {
      kinds.push("dot");
      dotsLeft -= 1;
    }
    if (dashesLeft > 0) {
      kinds.push("dash");
      dashesLeft -= 1;
    }
  }
  const events: KeyerEvent[] = [];
  let t = 0;
  for (const kind of kinds) {
    events.push({ type: "down", timestamp: t });
    t += cursor.press(kind === "dot" ? op.d : op.D);
    events.push({ type: "up", timestamp: t });
    t += op.d * (0.25 + cursor.unit());
  }
  return events;
}

/**
 * Key `text` (normalised: single spaces, no leading or trailing space) in the
 * operator's own rhythm, against `config` (the configured timings the keyer
 * runs with). Gaps are scaled to the operator's dot length d and lengthened to
 * the tolerance band of the configured pause wherever the pause floor
 * (Farnsworth spacing, Requirement 4.14) holds that pause at its configured
 * value. With u = config.unitMs, L = letterPauseUnits and W = wordPauseUnits:
 *   inside a letter   0.25 d to 1.25 d
 *   between letters   max(5 d, 1.25 L u) to max(7 d, 0.75 W u)
 *   between words     max(11.5 d, 1.25 W u) to that plus 3 d
 * For any unit estimate within 15 percent of d, the letter pause in force is
 * 4 × max(estimate, u) and so on, so these bands sit inside the timing
 * tolerance bands of the pauses in force. A final tick, drawn from the letter
 * band after the last press, commits the last letter without adding a space.
 * With word pause off, the letter band's upper end is max(7 d, lower end) and
 * word gaps start at 11.5 d.
 */
export function keyText(
  text: string,
  op: Operator,
  cursor: Cursor,
  config: TimingConfig,
): KeyerEvent[] {
  const u = config.unitMs;
  const letterLow = Math.max(5 * op.d, 1.25 * config.letterPauseUnits * u);
  const letterHigh =
    config.wordPauseUnits !== null
      ? Math.max(7 * op.d, 0.75 * config.wordPauseUnits * u)
      : Math.max(7 * op.d, letterLow);
  const wordLow =
    config.wordPauseUnits !== null
      ? Math.max(11.5 * op.d, 1.25 * config.wordPauseUnits * u)
      : 11.5 * op.d;
  const letterGap = (): number => letterLow + (letterHigh - letterLow) * cursor.unit();
  const wordGap = (): number => wordLow + 3 * op.d * cursor.unit();

  const events: KeyerEvent[] = [];
  let t = 0;
  const words = text.split(" ");
  words.forEach((word, wordIndex) => {
    [...word].forEach((char, charIndex) => {
      const elements = encode(char)[0] ?? [];
      elements.forEach((element, elementIndex) => {
        events.push({ type: "down", timestamp: t });
        t += cursor.press(element === "dot" ? op.d : op.D);
        events.push({ type: "up", timestamp: t });
        if (elementIndex < elements.length - 1) {
          t += op.d * (0.25 + cursor.unit());
        }
      });
      if (charIndex < word.length - 1) t += letterGap();
    });
    if (wordIndex < words.length - 1) t += wordGap();
  });
  events.push({ type: "tick", timestamp: t + letterGap() });
  return events;
}
