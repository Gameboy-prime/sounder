import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { classifyPress } from "../../engine";
import type { EffectiveTiming } from "../../engine";
import { holdMeterBoundaries, holdMeterZone, steppedFraction } from "./hold-meter";

const timingArb: fc.Arbitrary<EffectiveTiming> = fc
  .record({
    unitMs: fc.double({ min: 60, max: 1200, noNaN: true }),
    dotDash: fc.double({ min: 1, max: 6, noNaN: true }),
    longHold: fc.double({ min: 4, max: 20, noNaN: true }),
    minimumPressMs: fc.integer({ min: 0, max: 500 }),
  })
  .map(({ unitMs, dotDash, longHold, minimumPressMs }) => ({
    unitMs,
    dotDashThresholdMs: Math.min(dotDash, longHold - 0.5) * unitMs,
    longHoldThresholdMs: longHold * unitMs,
    letterPauseMs: 4 * unitMs,
    wordPauseMs: 9 * unitMs,
    minimumPressMs,
  }));

describe("holdMeterZone", () => {
  // Feature: compose-screen, Property 16: Hold meter zones agree with the classifier
  it("Property 16: the zone matches the classifier and the fraction is monotonic within 0..1", () => {
    fc.assert(
      fc.property(
        timingArb,
        fc.array(fc.double({ min: 0, max: 20000, noNaN: true }), { minLength: 2, maxLength: 20 }),
        (timing, durations) => {
          const sorted = [...durations].sort((a, b) => a - b);
          let previous = -1;
          for (const elapsed of sorted) {
            const reading = holdMeterZone(elapsed, timing);
            const result = classifyPress(elapsed, timing);
            const expected = result === "dash" ? "dash" : result === "long-hold" ? "menu" : "dot";
            expect(reading.zone).toBe(expected);
            expect(reading.fraction).toBeGreaterThanOrEqual(0);
            expect(reading.fraction).toBeLessThanOrEqual(1);
            expect(reading.fraction).toBeGreaterThanOrEqual(previous);
            previous = reading.fraction;
          }
          const { dashStart, menuStart } = holdMeterBoundaries(timing);
          expect(dashStart).toBeLessThanOrEqual(menuStart);
          expect(steppedFraction(holdMeterZone(0, timing), timing)).toBe(dashStart);
        },
      ),
      { numRuns: 300 },
    );
  });
});
