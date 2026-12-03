/**
 * Property 15: Pause floor (Farnsworth spacing).
 *
 * For any clamped config (word pause on or off) and any adaptive state (null,
 * uncalibrated, or calibrated with any unit estimate and valid threshold), the
 * effective long hold, letter pause and word pause are each at least their
 * configured units × the configured unit. When calibrated the effective unit
 * is the estimate (so it may be shorter than the configured unit), and the
 * dot/dash threshold stays below the long hold.
 *
 * Validates: Requirements 4.14, 10.18 (and 11.3)
 */

import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import { effectiveTiming } from "./effective-timing.js";
import { clampTimingConfig } from "./config.js";
import type { AdaptiveState, TimingConfig } from "./types.js";

const EPSILON = 1e-9;

/** Deliberately out-of-range configs, clamped before use. */
const configArb: fc.Arbitrary<TimingConfig> = fc
  .record({
    unitMs: fc.double({ min: -1000, max: 5000, noNaN: true }),
    dotDashThresholdUnits: fc.double({ min: -5, max: 40, noNaN: true }),
    longHoldThresholdUnits: fc.double({ min: -5, max: 40, noNaN: true }),
    letterPauseUnits: fc.double({ min: -5, max: 40, noNaN: true }),
    wordPauseUnits: fc.oneof(fc.constant(null), fc.double({ min: -5, max: 60, noNaN: true })),
    minimumPressMs: fc.double({ min: -100, max: 1000, noNaN: true }),
  })
  .map((loose) => clampTimingConfig(loose));

/**
 * A calibrated state as the adaptive module produces it: estimate in
 * [60, 1200], threshold in [1.1, 3] × estimate. Half the estimates sit well
 * below the configured unit (at most half of it), where the floor is what
 * holds the pauses.
 */
const calibratedArb = (config: TimingConfig): fc.Arbitrary<AdaptiveState> =>
  fc
    .record({
      unitEstimate: fc.oneof(
        fc.double({ min: 60, max: Math.max(60, config.unitMs / 2), noNaN: true }),
        fc.double({ min: 60, max: 1200, noNaN: true }),
      ),
      thresholdFactor: fc.double({ min: 1.1, max: 3, noNaN: true }),
      history: fc.array(fc.double({ min: 1, max: 5000, noNaN: true }), { maxLength: 20 }),
    })
    .map(({ unitEstimate, thresholdFactor, history }) => ({
      history,
      unitEstimate,
      threshold: unitEstimate * thresholdFactor,
      calibrated: true,
    }));

/** An uncalibrated state: estimates are ignored, whatever they hold. */
const uncalibratedArb: fc.Arbitrary<AdaptiveState> = fc.record({
  history: fc.array(fc.double({ min: 1, max: 5000, noNaN: true }), { maxLength: 20 }),
  unitEstimate: fc.double({ min: 60, max: 1200, noNaN: true }),
  threshold: fc.double({ min: 1, max: 5000, noNaN: true }),
  calibrated: fc.constant(false),
});

const caseArb = configArb.chain((config) =>
  fc.tuple(
    fc.constant(config),
    fc.oneof(
      fc.constant<AdaptiveState | null>(null),
      uncalibratedArb,
      calibratedArb(config),
      calibratedArb(config),
    ),
  ),
);

describe("Property 15: Pause floor (Farnsworth spacing)", () => {
  it("the long hold, letter pause and word pause never drop below their configured values", () => {
    fc.assert(
      fc.property(caseArb, ([config, adaptive]) => {
        const timing = effectiveTiming(config, adaptive);

        expect(timing.longHoldThresholdMs).toBeGreaterThanOrEqual(
          config.longHoldThresholdUnits * config.unitMs - EPSILON,
        );
        expect(timing.letterPauseMs).toBeGreaterThanOrEqual(
          config.letterPauseUnits * config.unitMs - EPSILON,
        );
        if (config.wordPauseUnits === null) {
          expect(timing.wordPauseMs).toBeNull();
        } else {
          expect(timing.wordPauseMs).not.toBeNull();
          expect(timing.wordPauseMs ?? 0).toBeGreaterThanOrEqual(
            config.wordPauseUnits * config.unitMs - EPSILON,
          );
        }

        if (adaptive !== null && adaptive.calibrated) {
          expect(timing.unitMs).toBe(adaptive.unitEstimate);
          expect(timing.dotDashThresholdMs).toBe(adaptive.threshold);
        } else {
          expect(timing.unitMs).toBe(config.unitMs);
        }
        expect(timing.dotDashThresholdMs).toBeLessThan(timing.longHoldThresholdMs);
        expect(timing.minimumPressMs).toBe(config.minimumPressMs);
      }),
      { numRuns: 1000 },
    );
  });
});
