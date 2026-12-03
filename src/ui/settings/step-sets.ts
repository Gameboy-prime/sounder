/**
 * The Step_Sets of the Number_Rows and the Safe_Timing rule as it applies to them
 * (Requirement 13).
 *
 * Every timing set takes its limits from the ranges `clampTimingConfig` enforces, so stepping
 * can never produce a value the engine would change. The unit is stepped in whole words per
 * minute (1 to 20, `1200 / wpm` ms); the minimum press set leaves out the values that would make
 * every press a hold at the current unit.
 *
 * Pure: no React, no DOM, no clock.
 */

import { clampTimingConfig } from "../../engine";
import { MINIMUM_PRESS_STEP_MS, isSafeTiming, largestSafeMinimumPress } from "../../state";
import type { TimingSettings } from "../../state";
import type { StepValue } from "./value-stepper";

/** PARIS standard: one unit in ms is 1200 divided by words per minute. */
export const MS_PER_UNIT_AT_ONE_WPM = 1200;

const LOWEST = clampTimingConfig({
  unitMs: Number.NEGATIVE_INFINITY,
  longHoldThresholdUnits: Number.NEGATIVE_INFINITY,
  letterPauseUnits: Number.NEGATIVE_INFINITY,
  wordPauseUnits: Number.NEGATIVE_INFINITY,
  minimumPressMs: Number.NEGATIVE_INFINITY,
});
const HIGHEST = clampTimingConfig({
  unitMs: Number.POSITIVE_INFINITY,
  longHoldThresholdUnits: Number.POSITIVE_INFINITY,
  letterPauseUnits: Number.POSITIVE_INFINITY,
  wordPauseUnits: Number.POSITIVE_INFINITY,
  minimumPressMs: Number.POSITIVE_INFINITY,
});

/** The ranges `clampTimingConfig` enforces, read from it so the two can never disagree. */
export const TIMING_LIMITS = {
  wpm: {
    min: MS_PER_UNIT_AT_ONE_WPM / HIGHEST.unitMs,
    max: MS_PER_UNIT_AT_ONE_WPM / LOWEST.unitMs,
  },
  longHold: { min: LOWEST.longHoldThresholdUnits, max: HIGHEST.longHoldThresholdUnits },
  letterPause: { min: LOWEST.letterPauseUnits, max: HIGHEST.letterPauseUnits },
  wordPause: { min: LOWEST.wordPauseUnits ?? 0, max: HIGHEST.wordPauseUnits ?? 0 },
  minimumPress: { min: LOWEST.minimumPressMs, max: HIGHEST.minimumPressMs },
} as const;

/** The numbers from `min` to `max` in steps of `step`, rounded so 0.1 steps compare exactly. */
function steps(min: number, max: number, step: number): number[] {
  const count = Math.round((max - min) / step) + 1;
  return Array.from({ length: count }, (_, i) => Math.round((min + i * step) * 1000) / 1000);
}

const { wpm, longHold, letterPause, wordPause, minimumPress } = TIMING_LIMITS;
export const WPM_STEPS: readonly number[] = steps(wpm.min, wpm.max, 1);
export const LONG_HOLD_STEPS: readonly number[] = steps(longHold.min, longHold.max, 1);
export const LETTER_PAUSE_STEPS: readonly number[] = steps(letterPause.min, letterPause.max, 1);
export const WORD_PAUSE_STEPS: readonly StepValue[] = [
  ...steps(wordPause.min, wordPause.max, 1),
  "off",
];
export const TEXT_SIZE_STEPS: readonly number[] = steps(1, 2, 0.1);
export const VOICE_STEPS: readonly number[] = steps(0.5, 2, 0.1);
export const VOLUME_STEPS: readonly number[] = steps(0, 1, 0.1);
const ALL_MINIMUM_PRESS_STEPS = steps(minimumPress.min, minimumPress.max, MINIMUM_PRESS_STEP_MS);

export function unitMsForWpm(wpm: number): number {
  return MS_PER_UNIT_AT_ONE_WPM / wpm;
}

export function wpmForUnitMs(unitMs: number): number {
  return MS_PER_UNIT_AT_ONE_WPM / unitMs;
}

/** The minimum press values that keep Safe_Timing at `unitMs`. */
export function minimumPressSteps(unitMs: number): readonly number[] {
  return ALL_MINIMUM_PRESS_STEPS.filter((ms) => isSafeTiming({ unitMs, minimumPressMs: ms }));
}

/** The largest value in `minimumPressSteps(unitMs)`. */
export function largestMinimumPressStep(unitMs: number): number {
  return minimumPressSteps(unitMs).at(-1) ?? 0;
}

/**
 * The timing after a confirmed unit change: the minimum press is lowered to the largest safe
 * value when the new unit would leave no tap. `adjusted` says whether it was lowered, so the
 * screen can announce it.
 */
export function withUnit(
  timing: TimingSettings,
  unitMs: number,
): { timing: TimingSettings; adjusted: boolean } {
  if (isSafeTiming({ unitMs, minimumPressMs: timing.minimumPressMs })) {
    return { timing: { ...timing, unitMs }, adjusted: false };
  }
  return {
    timing: { ...timing, unitMs, minimumPressMs: largestSafeMinimumPress(unitMs) },
    adjusted: true,
  };
}

export type TimingRow = "unit" | "long-hold" | "letter-pause" | "word-pause" | "minimum-press";

/** The Step_Set a timing row steps through, given the timing in force. */
export function timingStepSet(row: TimingRow, timing: TimingSettings): readonly StepValue[] {
  switch (row) {
    case "unit":
      return WPM_STEPS;
    case "long-hold":
      return LONG_HOLD_STEPS;
    case "letter-pause":
      return LETTER_PAUSE_STEPS;
    case "word-pause":
      return WORD_PAUSE_STEPS;
    case "minimum-press":
      return minimumPressSteps(timing.unitMs);
  }
}

/** A timing row's current value in its Step_Set's terms (words per minute for the unit). */
export function timingValue(row: TimingRow, timing: TimingSettings): StepValue {
  switch (row) {
    case "unit":
      return wpmForUnitMs(timing.unitMs);
    case "long-hold":
      return timing.longHoldThresholdUnits;
    case "letter-pause":
      return timing.letterPauseUnits;
    case "word-pause":
      return timing.wordPauseUnits ?? "off";
    case "minimum-press":
      return timing.minimumPressMs;
  }
}

/** The timing with one row confirmed at `value`, keeping Safe_Timing. */
export function withTimingValue(
  row: TimingRow,
  timing: TimingSettings,
  value: StepValue,
): { timing: TimingSettings; adjusted: boolean } {
  const number = value === "off" ? null : value;
  switch (row) {
    case "unit":
      return withUnit(timing, unitMsForWpm(number ?? wpmForUnitMs(timing.unitMs)));
    case "long-hold":
      return {
        timing: { ...timing, longHoldThresholdUnits: number ?? timing.longHoldThresholdUnits },
        adjusted: false,
      };
    case "letter-pause":
      return {
        timing: { ...timing, letterPauseUnits: number ?? timing.letterPauseUnits },
        adjusted: false,
      };
    case "word-pause":
      return { timing: { ...timing, wordPauseUnits: number }, adjusted: false };
    case "minimum-press": {
      const safe = isSafeTiming({ unitMs: timing.unitMs, minimumPressMs: number ?? 0 });
      const minimumPressMs = safe ? (number ?? 0) : largestSafeMinimumPress(timing.unitMs);
      return { timing: { ...timing, minimumPressMs }, adjusted: !safe };
    }
  }
}
