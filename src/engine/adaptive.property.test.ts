// Feature: morse-engine, Property 4: Adaptive convergence
// Feature: morse-engine, Property 5: Adaptive bounds
// Feature: morse-engine, Property 14: Estimate robustness

import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import { resetAdaptive, updateAdaptive, MAX_HISTORY } from "./adaptive.js";
import { clampTimingConfig } from "./config.js";
import { effectiveTiming } from "./effective-timing.js";
import { JITTER, makeCursor, noiseArb, operatorArb } from "./test-helpers.js";
import type { Operator } from "./test-helpers.js";
import type { AdaptiveState, TimingConfig } from "./types.js";

const configFor = (unitMs: number): TimingConfig => ({
  unitMs,
  dotDashThresholdUnits: 2,
  longHoldThresholdUnits: 7,
  letterPauseUnits: 4,
  wordPauseUnits: 9,
  minimumPressMs: 30,
});

/** Dots and dashes of an operator, jittered, interleaved. */
function pressesFor(op: Operator, dots: number, dashes: number, noise: number[]) {
  const cursor = makeCursor(noise);
  const durations: number[] = [];
  let dotsLeft = dots;
  let dashesLeft = dashes;
  while (dotsLeft > 0 || dashesLeft > 0) {
    if (dotsLeft > 0) {
      durations.push(cursor.press(op.d));
      dotsLeft -= 1;
    }
    if (dashesLeft > 0) {
      durations.push(cursor.press(op.D));
      dashesLeft -= 1;
    }
  }
  return durations;
}

function feed(config: TimingConfig, durations: readonly number[]): AdaptiveState {
  let state = resetAdaptive(config);
  for (const duration of durations) {
    state = updateAdaptive(state, duration, config, true);
  }
  return state;
}

// ---------------------------------------------------------------------------
// Property 4: Adaptive convergence (Requirement 4.3)
//
// For any operator with dot length d and dash length D >= 2.2 d, press jitter
// up to 15 percent, and any starting unit in range whose long hold exceeds the
// operator's slowest dash, once the window holds 12 presses with at least 3
// dots and 3 dashes, the dot/dash threshold lies strictly between the
// operator's longest dot (1.15 d) and shortest dash (0.85 D).
// No early exits: every generated case is checked.
// ---------------------------------------------------------------------------

describe("Property 4: Adaptive convergence", () => {
  it("threshold lies strictly between the longest dot and the shortest dash", () => {
    fc.assert(
      fc.property(
        operatorArb,
        fc
          .record({
            dots: fc.integer({ min: 3, max: 9 }),
            dashes: fc.integer({ min: 3, max: 9 }),
          })
          .filter(({ dots, dashes }) => dots + dashes >= 12),
        noiseArb(40),
        (op, { dots, dashes }, noise) => {
          const state = feed(configFor(op.startUnit), pressesFor(op, dots, dashes, noise));
          expect(state.calibrated).toBe(true);
          expect(state.threshold).toBeGreaterThan((1 + JITTER) * op.d);
          expect(state.threshold).toBeLessThan((1 - JITTER) * op.D);
        },
      ),
      { numRuns: 500 },
    );
  });
});

describe("Property 4: Adaptive convergence, worst case", () => {
  it("holds when every dot is 15 percent long and every dash 15 percent short", () => {
    // Dashes exactly 2.2 d is the tightest operator the property admits. Random
    // jitter rarely lines all three extremes up, so this case is explicit.
    fc.assert(
      fc.property(
        operatorArb,
        fc
          .record({
            dots: fc.integer({ min: 3, max: 9 }),
            dashes: fc.integer({ min: 3, max: 9 }),
          })
          .filter(({ dots, dashes }) => dots + dashes >= 12),
        (op, { dots, dashes }) => {
          const longestDot = (1 + JITTER) * op.d;
          const shortestDash = (1 - JITTER) * 2.2 * op.d;
          const durations: number[] = [];
          for (let i = 0; i < Math.max(dots, dashes); i += 1) {
            if (i < dots) durations.push(longestDot);
            if (i < dashes) durations.push(shortestDash);
          }
          const state = feed(configFor(op.startUnit), durations);
          expect(state.calibrated).toBe(true);
          expect(state.threshold).toBeGreaterThan(longestDot);
          expect(state.threshold).toBeLessThan(shortestDash);
        },
      ),
      { numRuns: 300 },
    );
  });
});

// ---------------------------------------------------------------------------
// Property 5: Adaptive bounds (Requirement 4.4)
// ---------------------------------------------------------------------------

describe("Property 5: Adaptive bounds", () => {
  it("the estimated unit stays in [60, 1200] and every timing in force stays in its range", () => {
    fc.assert(
      fc.property(
        fc.array(fc.double({ min: 1, max: 20000, noNaN: true }), { maxLength: 60 }),
        fc.record({
          unitMs: fc.double({ min: -1000, max: 5000, noNaN: true }),
          dotDashThresholdUnits: fc.double({ min: -5, max: 40, noNaN: true }),
          longHoldThresholdUnits: fc.double({ min: -5, max: 40, noNaN: true }),
          letterPauseUnits: fc.double({ min: -5, max: 40, noNaN: true }),
          wordPauseUnits: fc.oneof(fc.constant(null), fc.double({ min: -5, max: 60, noNaN: true })),
          minimumPressMs: fc.double({ min: -100, max: 1000, noNaN: true }),
        }),
        (durations, loose) => {
          const config = clampTimingConfig(loose);
          const state = feed(config, durations);
          expect(state.unitEstimate).toBeGreaterThanOrEqual(60);
          expect(state.unitEstimate).toBeLessThanOrEqual(1200);

          const timing = effectiveTiming(config, state);
          const u = timing.unitMs;
          // The pause floor (Requirement 4.14) holds the long hold and the
          // pauses at their configured values for a fast operator, so their
          // upper bounds count in the larger of the two units.
          const pauseUnit = Math.max(u, config.unitMs);
          expect(u).toBeGreaterThanOrEqual(60);
          expect(u).toBeLessThanOrEqual(1200);
          expect(timing.longHoldThresholdMs).toBeGreaterThanOrEqual(4 * u - 1e-9);
          expect(timing.longHoldThresholdMs).toBeLessThanOrEqual(20 * pauseUnit + 1e-9);
          expect(timing.letterPauseMs).toBeGreaterThanOrEqual(2 * u - 1e-9);
          expect(timing.letterPauseMs).toBeLessThanOrEqual(12 * pauseUnit + 1e-9);
          if (timing.wordPauseMs !== null) {
            expect(timing.wordPauseMs).toBeGreaterThanOrEqual(6 * u - 1e-9);
            expect(timing.wordPauseMs).toBeLessThanOrEqual(30 * pauseUnit + 1e-9);
          }
          expect(timing.dotDashThresholdMs).toBeGreaterThan(0);
          expect(timing.dotDashThresholdMs).toBeLessThan(timing.longHoldThresholdMs);
          expect(timing.minimumPressMs).toBe(config.minimumPressMs);
        },
      ),
      { numRuns: 500 },
    );
  });

  it("the history never holds more than MAX_HISTORY presses", () => {
    fc.assert(
      fc.property(
        fc.array(fc.double({ min: 1, max: 5000, noNaN: true }), { maxLength: 80 }),
        (durations) => {
          expect(feed(configFor(240), durations).history.length).toBeLessThanOrEqual(MAX_HISTORY);
        },
      ),
      { numRuns: 200 },
    );
  });
});

// ---------------------------------------------------------------------------
// Property 14: Estimate robustness (Requirement 4.7)
//
// Adding one arbitrary press to a window that already holds at least 5 presses
// in each cluster changes the estimated unit by at most 25 percent. The window
// stays below MAX_HISTORY so that adding a press evicts nothing.
// ---------------------------------------------------------------------------

describe("Property 14: Estimate robustness", () => {
  it("one arbitrary press moves the estimated unit by at most 25 percent", () => {
    fc.assert(
      fc.property(
        operatorArb,
        fc.integer({ min: 5, max: 9 }),
        fc.integer({ min: 5, max: 9 }),
        noiseArb(40),
        fc.oneof(
          fc.double({ min: 0, max: 6000, noNaN: true }),
          fc.constantFrom(0, 1, 30, 60, 100000),
        ),
        (op, dots, dashes, noise, extra) => {
          const config = configFor(op.startUnit);
          const before = feed(config, pressesFor(op, dots, dashes, noise));
          expect(before.calibrated).toBe(true);
          const after = updateAdaptive(before, extra, config, true);
          const change = Math.abs(after.unitEstimate - before.unitEstimate) / before.unitEstimate;
          expect(change).toBeLessThanOrEqual(0.25);
        },
      ),
      { numRuns: 1000 },
    );
  });
});
