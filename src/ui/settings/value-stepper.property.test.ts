import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { stepIndex, stepValue } from "./value-stepper";
import type { StepValue } from "./value-stepper";

/** Rising, distinct numbers, sometimes followed by "off", as every Step_Set is. */
const stepSet: fc.Arbitrary<StepValue[]> = fc
  .tuple(
    fc.uniqueArray(fc.integer({ min: -1000, max: 1000 }), { minLength: 1, maxLength: 40 }),
    fc.boolean(),
  )
  .map(([numbers, withOff]) => {
    const sorted = [...numbers].sort((a, b) => a - b);
    return withOff ? [...sorted, "off" as const] : sorted;
  });

function tapTimes(set: readonly StepValue[], start: StepValue, taps: number): StepValue {
  let value = start;
  for (let i = 0; i < taps; i++) value = stepValue(set, value);
  return value;
}

describe("Value_Stepper", () => {
  // Feature: settings-and-learn, Property 3: Stepped values stay inside the Step_Set
  it("Property 3: from a member or a value between members, every tap lands on a member", () => {
    fc.assert(
      fc.property(
        stepSet,
        fc.oneof(fc.double({ min: -2000, max: 2000, noNaN: true }), fc.constant("off" as const)),
        fc.integer({ min: 1, max: 100 }),
        (set, start, taps) => {
          expect(stepIndex(set, tapTimes(set, start, taps))).not.toBe(-1);
        },
      ),
      { numRuns: 300 },
    );
  });

  // Feature: settings-and-learn, Property 4: Stepping wraps
  it("Property 4: n taps on a Step_Set of n values return to the starting value", () => {
    fc.assert(
      fc.property(
        stepSet.chain((set) => fc.tuple(fc.constant(set), fc.constantFrom(...set))),
        ([set, start]) => {
          expect(tapTimes(set, start, set.length)).toBe(start);
        },
      ),
      { numRuns: 300 },
    );
  });
});
