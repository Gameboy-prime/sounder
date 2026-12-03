/**
 * The Number_Rows: what each one steps through, how its value reads, its range in words, and
 * the settings change a confirmed value makes (Requirements 12, 13 and 16).
 *
 * Pure: no React, no DOM, no store.
 */

import { TEXT_SCALE_MAX, TEXT_SCALE_MIN, VOICE_RANGE } from "../../state";
import type { Settings, TimingSettings } from "../../state";
import {
  TEXT_SIZE_STEPS,
  TIMING_LIMITS,
  VOICE_STEPS,
  VOLUME_STEPS,
  largestMinimumPressStep,
  timingStepSet,
  timingValue,
  unitMsForWpm,
  withTimingValue,
  wpmForUnitMs,
} from "./step-sets";
import type { TimingRow } from "./step-sets";
import type { StepValue } from "./value-stepper";

export type NumberRowId = TimingRow | "voice-rate" | "voice-pitch" | "volume" | "text-size";

/** A confirmed number: the change to store, and whether the minimum press had to be lowered. */
export interface NumberChange {
  readonly change: Partial<Settings>;
  readonly minimumPressLowered: boolean;
}

export interface NumberRow {
  readonly id: NumberRowId;
  readonly label: string;
  /** Timing rows that could stop presses being read as before are checked (Decision 3). */
  readonly needsTimingCheck: boolean;
  steps(settings: Settings): readonly StepValue[];
  read(settings: Settings): StepValue;
  /** The value as the row and the editor show it. */
  format(value: StepValue, settings: Settings): string;
  /** The range in words, for example "4 to 20 units". */
  range(settings: Settings): string;
  confirm(settings: Settings, value: StepValue): NumberChange;
}

const percent = (fraction: number) => `${Math.round(fraction * 100)} %`;
const oneDecimal = (value: number) => value.toFixed(1);
const asNumber = (value: StepValue, fallback: number) => (value === "off" ? fallback : value);

/** "7 units · 1680 ms" at the configured unit. */
function units(value: StepValue, timing: TimingSettings): string {
  if (value === "off") return "Off";
  return `${value} units · ${Math.round(value * timing.unitMs)} ms`;
}

function timingRow(
  id: TimingRow,
  label: string,
  format: (value: StepValue, timing: TimingSettings) => string,
  range: (timing: TimingSettings) => string,
  needsTimingCheck: boolean,
): NumberRow {
  return {
    id,
    label,
    needsTimingCheck,
    steps: (s) => timingStepSet(id, s.timing),
    read: (s) => timingValue(id, s.timing),
    format: (value, s) => format(value, s.timing),
    range: (s) => range(s.timing),
    confirm(s, value) {
      const result = withTimingValue(id, s.timing, value);
      return { change: { timing: result.timing }, minimumPressLowered: result.adjusted };
    },
  };
}

function plainRow(
  id: NumberRowId,
  label: string,
  steps: readonly StepValue[],
  read: (s: Settings) => number,
  format: (value: number) => string,
  range: string,
  change: (value: number) => Partial<Settings>,
): NumberRow {
  return {
    id,
    label,
    needsTimingCheck: false,
    steps: () => steps,
    read,
    format: (value, s) => format(asNumber(value, read(s))),
    range: () => range,
    confirm: (s, value) => ({
      change: change(asNumber(value, read(s))),
      minimumPressLowered: false,
    }),
  };
}

const { wpm, longHold, letterPause, wordPause } = TIMING_LIMITS;

export const NUMBER_ROWS: Readonly<Record<NumberRowId, NumberRow>> = {
  unit: timingRow(
    "unit",
    "Unit",
    (value, t) => {
      const speed = asNumber(value, wpmForUnitMs(t.unitMs));
      return `${Math.round(speed * 10) / 10} wpm · ${Math.round(unitMsForWpm(speed))} ms`;
    },
    () => `${wpm.min} to ${wpm.max} wpm`,
    true,
  ),
  "long-hold": timingRow(
    "long-hold",
    "Long hold",
    units,
    () => `${longHold.min} to ${longHold.max} units`,
    true,
  ),
  "letter-pause": timingRow(
    "letter-pause",
    "Letter pause",
    units,
    () => `${letterPause.min} to ${letterPause.max} units`,
    false,
  ),
  "word-pause": timingRow(
    "word-pause",
    "Word pause",
    units,
    () => `${wordPause.min} to ${wordPause.max} units, or Off`,
    false,
  ),
  "minimum-press": timingRow(
    "minimum-press",
    "Minimum press",
    (value) => `${asNumber(value, 0)} ms`,
    (t) => `0 to ${largestMinimumPressStep(t.unitMs)} ms`,
    true,
  ),
  "voice-rate": plainRow(
    "voice-rate",
    "Rate",
    VOICE_STEPS,
    (s) => s.voiceRate,
    oneDecimal,
    `${oneDecimal(VOICE_RANGE.min)} to ${oneDecimal(VOICE_RANGE.max)}`,
    (voiceRate) => ({ voiceRate }),
  ),
  "voice-pitch": plainRow(
    "voice-pitch",
    "Pitch",
    VOICE_STEPS,
    (s) => s.voicePitch,
    oneDecimal,
    `${oneDecimal(VOICE_RANGE.min)} to ${oneDecimal(VOICE_RANGE.max)}`,
    (voicePitch) => ({ voicePitch }),
  ),
  volume: plainRow(
    "volume",
    "Volume",
    VOLUME_STEPS,
    (s) => s.volume,
    percent,
    "0 to 100 %",
    (volume) => ({ volume }),
  ),
  "text-size": plainRow(
    "text-size",
    "Text size",
    TEXT_SIZE_STEPS,
    (s) => s.textScale,
    percent,
    `${Math.round(TEXT_SCALE_MIN * 100)} to ${Math.round(TEXT_SCALE_MAX * 100)} %`,
    (textScale) => ({ textScale }),
  ),
};
