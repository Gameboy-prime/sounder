import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { clampTimingConfig } from "../../engine";
import { DEFAULT_TIMING, isSafeTiming } from "../../state";
import type { TimingSettings } from "../../state";
import {
  LETTER_PAUSE_STEPS,
  LONG_HOLD_STEPS,
  WORD_PAUSE_STEPS,
  WPM_STEPS,
  minimumPressSteps,
  timingStepSet,
  timingValue,
  unitMsForWpm,
  withTimingValue,
} from "./step-sets";
import type { TimingRow } from "./step-sets";
import { stepValue } from "./value-stepper";

const ROWS: readonly TimingRow[] = [
  "unit",
  "long-hold",
  "letter-pause",
  "word-pause",
  "minimum-press",
];

describe("timing Step_Sets", () => {
  // Feature: settings-and-learn, Property 5: Timing Step_Set values survive clamping
  it("Property 5: clampTimingConfig leaves every timing Step_Set value unchanged", () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...WPM_STEPS),
        fc.constantFrom(...LONG_HOLD_STEPS),
        fc.constantFrom(...LETTER_PAUSE_STEPS),
        fc.constantFrom(...WORD_PAUSE_STEPS),
        fc.integer({ min: 0, max: WPM_STEPS.length - 1 }),
        fc.nat(),
        (wpm, longHold, letterPause, wordPause, unitIndex, pick) => {
          const unitMs = unitMsForWpm(wpm);
          const pressSet = minimumPressSteps(unitMsForWpm(WPM_STEPS[unitIndex] ?? 1));
          const minimumPressMs = pressSet[pick % pressSet.length] ?? 0;
          const config = {
            unitMs,
            dotDashThresholdUnits: 2,
            longHoldThresholdUnits: longHold,
            letterPauseUnits: letterPause,
            wordPauseUnits: wordPause === "off" ? null : wordPause,
            minimumPressMs,
          };
          expect(clampTimingConfig(config)).toEqual(config);
        },
      ),
      { numRuns: 300 },
    );
  });

  // Feature: settings-and-learn, Property 6: Produced timing is always safe
  it("Property 6: any sequence of timing edits through the Settings keeps a tap possible", () => {
    const edit = fc.record({
      row: fc.constantFrom(...ROWS),
      taps: fc.integer({ min: 0, max: 25 }),
    });
    fc.assert(
      fc.property(fc.array(edit, { maxLength: 30 }), (edits) => {
        let timing: TimingSettings = DEFAULT_TIMING;
        for (const { row, taps } of edits) {
          const set = timingStepSet(row, timing);
          let pending = timingValue(row, timing);
          for (let i = 0; i < taps; i++) pending = stepValue(set, pending);
          timing = withTimingValue(row, timing, pending).timing;
          expect(isSafeTiming(timing)).toBe(true);
        }
      }),
      { numRuns: 300 },
    );
  });
});
