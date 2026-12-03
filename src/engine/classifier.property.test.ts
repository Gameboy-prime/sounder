// Feature: morse-engine, Property 7: One press, one meaning

import { describe, it } from "vitest";
import * as fc from "fast-check";
import { classify } from "./classifier.js";
import type { TimingConfig, PressResult } from "./types.js";

/** fast-check arbitrary for a valid, clamped TimingConfig */
const validTimingConfig: fc.Arbitrary<TimingConfig> = fc
  .record({
    unitMs: fc.integer({ min: 60, max: 1200 }),
    longHoldThresholdUnits: fc.double({ min: 4, max: 20, noNaN: true }),
    minimumPressMs: fc.integer({ min: 0, max: 500 }),
    letterPauseUnits: fc.double({ min: 2, max: 12, noNaN: true }),
    wordPauseUnits: fc.oneof(
      fc.double({ min: 6, max: 30, noNaN: true }),
      fc.constant(null),
    ),
  })
  .chain(({ unitMs, longHoldThresholdUnits, ...rest }) =>
    fc
      .double({ min: 0.01, max: longHoldThresholdUnits - 0.01, noNaN: true })
      .map(dotDashThresholdUnits => ({
        unitMs,
        dotDashThresholdUnits,
        longHoldThresholdUnits,
        ...rest,
      })),
  );

const VALID_RESULTS: Set<PressResult> = new Set(["dot", "dash", "long-hold", "ignored"]);

// ---------------------------------------------------------------------------
// Property 7: One press, one meaning
//
// For all finite non-negative press durations and all valid TimingConfig
// values, classify returns exactly one PressResult from the set
// { "dot", "dash", "long-hold", "ignored" }.
// ---------------------------------------------------------------------------

describe("Property 7: One press, one meaning", () => {
  it("classify always returns exactly one valid PressResult", () => {
    // Feature: morse-engine, Property 7: One press, one meaning
    fc.assert(
      fc.property(
        fc.double({ min: 0, max: 10_000, noNaN: true }),
        validTimingConfig,
        (durationMs, config) => {
          const result = classify(durationMs, config);
          return VALID_RESULTS.has(result);
        },
      ),
      { numRuns: 500 },
    );
  });

  it("classify never returns undefined or null", () => {
    // Feature: morse-engine, Property 7: One press, one meaning (no-undefined)
    fc.assert(
      fc.property(
        fc.double({ min: 0, max: 10_000, noNaN: true }),
        validTimingConfig,
        (durationMs, config) => {
          const result = classify(durationMs, config);
          return result !== undefined && result !== null;
        },
      ),
      { numRuns: 500 },
    );
  });

  it("boundaries are exhaustive: for any duration, exactly one branch fires", () => {
    // Feature: morse-engine, Property 7: One press, one meaning (exhaustive coverage)
    fc.assert(
      fc.property(
        fc.double({ min: 0, max: 10_000, noNaN: true }),
        validTimingConfig,
        (durationMs, config) => {
          const result = classify(durationMs, config);
          const { minimumPressMs, dotDashThresholdUnits, longHoldThresholdUnits, unitMs } = config;
          const dotDashMs = dotDashThresholdUnits * unitMs;
          const longHoldMs = longHoldThresholdUnits * unitMs;

          if (durationMs < minimumPressMs) return result === "ignored";
          if (durationMs < dotDashMs) return result === "dot";
          if (durationMs < longHoldMs) return result === "dash";
          return result === "long-hold";
        },
      ),
      { numRuns: 500 },
    );
  });
});
