import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { stopMeterReading, stopMeterSteps } from "./stop-meter";

const longHoldArb = fc.integer({ min: 240, max: 24_000 });
/** Elapsed times from before the press to well past the long hold, in any order. */
const samplesArb = fc.array(fc.double({ min: -1_000, max: 60_000, noNaN: true }), {
  minLength: 1,
  maxLength: 200,
});

describe("Stop_Meter", () => {
  // Feature: phrases-and-alarm, Property 22: The stepped Stop_Meter changes at most three times a second
  it("the stepped meter is non-decreasing, stepped and changes at most three times a second", () => {
    fc.assert(
      fc.property(longHoldArb, samplesArb, (longHoldMs, samples) => {
        const steps = stopMeterSteps(longHoldMs);
        expect(steps).toBeGreaterThanOrEqual(1);
        expect(steps).toBeLessThanOrEqual(4);
        // The operator's samples plus an even grid over the whole hold, so every boundary is seen.
        const grid = Array.from(
          { length: 241 },
          (_, i) => -longHoldMs * 0.1 + (i * longHoldMs * 1.2) / 240,
        );
        const sorted = [...samples, ...grid].sort((a, b) => a - b);
        const readings = sorted.map((elapsed) => stopMeterReading(elapsed, longHoldMs, true));
        const allowed = Array.from({ length: steps + 1 }, (_, k) => k / steps);
        // Plain checks first, then one expect on the first failing reading, so the property is
        // the same but costs a few hundred expect calls per run instead of tens of thousands
        // (it ran close to Vitest's 5 s timeout on a busy machine; offline-and-deploy task 14).
        const bad = readings.findIndex(
          (r, i) =>
            !allowed.includes(r.fraction) ||
            r.step === null ||
            r.fraction !== (r.step ?? 0) / steps ||
            (i > 0 && r.fraction < readings[i - 1]!.fraction),
        );
        if (bad >= 0) {
          const r = readings[bad]!;
          expect(allowed).toContain(r.fraction);
          expect(r.step).not.toBeNull();
          expect(r.fraction).toBe((r.step ?? 0) / steps);
          expect(r.fraction).toBeGreaterThanOrEqual(readings[bad - 1]!.fraction);
        }
        // Within any 1,000 ms window of elapsed time the samples show at most four distinct
        // values, that is at most three changes. The readings are non-decreasing (checked
        // above), so the distinct values in a window are one more than the changes inside it,
        // counted with a prefix sum.
        const changesUpTo = [0];
        for (let k = 1; k < readings.length; k++) {
          changesUpTo.push(
            changesUpTo[k - 1]! + (readings[k]!.fraction !== readings[k - 1]!.fraction ? 1 : 0),
          );
        }
        let end = 0;
        let worst = 0;
        for (let i = 0; i < sorted.length; i++) {
          if (end < i) end = i;
          while (end + 1 < sorted.length && sorted[end + 1]! - sorted[i]! <= 1_000) end++;
          worst = Math.max(worst, changesUpTo[end]! - changesUpTo[i]!);
        }
        expect(worst).toBeLessThanOrEqual(3);
        // The value as a function of elapsed time: its own boundaries are at least 340 ms apart.
        const boundaries = Array.from({ length: steps }, (_, k) => ((k + 1) * longHoldMs) / steps);
        for (let k = 0; k < boundaries.length; k++) {
          const window = boundaries.filter(
            (b) => b >= boundaries[k]! && b <= boundaries[k]! + 1_000,
          );
          expect(window.length).toBeLessThanOrEqual(3);
          const at = stopMeterReading(boundaries[k]!, longHoldMs, true).fraction;
          const before = stopMeterReading(
            boundaries[k]! - 1e-6 * longHoldMs,
            longHoldMs,
            true,
          ).fraction;
          expect(at).toBeGreaterThan(before);
        }
      }),
      { numRuns: 200 },
    );
  });

  // Feature: phrases-and-alarm, Property 22: The stepped Stop_Meter changes at most three times a second
  it("with reduced motion off, the fill is clamp(elapsed / longHold, 0, 1)", () => {
    fc.assert(
      fc.property(
        longHoldArb,
        fc.double({ min: -1_000, max: 60_000, noNaN: true }),
        (longHoldMs, elapsed) => {
          const r = stopMeterReading(elapsed, longHoldMs, false);
          const expected = Math.min(1, Math.max(0, elapsed / longHoldMs));
          expect(r.fraction).toBeCloseTo(expected, 12);
          expect(r.step).toBeNull();
        },
      ),
      { numRuns: 200 },
    );
  });

  it("shows quarters at the default long hold of 1,680 ms", () => {
    expect(stopMeterSteps(1_680)).toBe(4);
    expect(stopMeterReading(419, 1_680, true).fraction).toBe(0);
    expect(stopMeterReading(420, 1_680, true).fraction).toBe(0.25);
    expect(stopMeterReading(1_680, 1_680, true).fraction).toBe(1);
  });

  it("is total for unusable timing values", () => {
    for (const longHold of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      for (const reduced of [true, false]) {
        const r = stopMeterReading(500, longHold, reduced);
        expect(r.fraction).toBe(0);
      }
    }
    expect(stopMeterReading(Number.NaN, 1_000, true).fraction).toBe(0);
  });
});
