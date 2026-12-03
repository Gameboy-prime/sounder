/**
 * Timing configuration helpers.
 *
 * clampTimingConfig — force every field into its valid range.
 * defaultTimingConfig — return the default config for a given switch source.
 *
 * Engine functions assume they receive a clamped config.
 * No DOM, no React, no external imports.
 */

import type { TimingConfig, SwitchSource } from "./types.js";

// ---------------------------------------------------------------------------
// Defaults (source-independent unless noted)
// ---------------------------------------------------------------------------

const DEFAULT_UNIT_MS = 240; // 5 wpm
const DEFAULT_DOT_DASH_THRESHOLD_UNITS = 2;
const DEFAULT_LONG_HOLD_THRESHOLD_UNITS = 7;
const DEFAULT_LETTER_PAUSE_UNITS = 4;
const DEFAULT_WORD_PAUSE_UNITS = 9;
const DEFAULT_MINIMUM_PRESS_MS_FAST = 30; // keyboard / pointer / gamepad
const DEFAULT_MINIMUM_PRESS_MS_BLINK = 250;

// ---------------------------------------------------------------------------
// clampTimingConfig
// ---------------------------------------------------------------------------

/**
 * Return a TimingConfig with every field forced into its valid range.
 * Fields absent from the partial input receive their default values
 * (equivalent to defaultTimingConfig("keyboard")).
 *
 * Clamping rules:
 *   unitMs              → [60, 1200]
 *   longHoldThresholdUnits → [4, 20]  (clamped first so dot/dash can reference it)
 *   dotDashThresholdUnits  → (0, longHoldThresholdUnits), default 2
 *   letterPauseUnits    → [2, 12]
 *   wordPauseUnits      → [6, 30] if non-null; null is preserved
 *   minimumPressMs      → [0, 500]
 */
export function clampTimingConfig(config: Partial<TimingConfig>): TimingConfig {
  const unitMs = clamp(
    config.unitMs ?? DEFAULT_UNIT_MS,
    60,
    1200,
  );

  const longHoldThresholdUnits = clamp(
    config.longHoldThresholdUnits ?? DEFAULT_LONG_HOLD_THRESHOLD_UNITS,
    4,
    20,
  );

  const rawDotDash = config.dotDashThresholdUnits ?? DEFAULT_DOT_DASH_THRESHOLD_UNITS;
  // Must be > 0 and < longHoldThresholdUnits
  const dotDashThresholdUnits = clamp(rawDotDash, 0.01, longHoldThresholdUnits - 0.01);

  const letterPauseUnits = clamp(
    config.letterPauseUnits ?? DEFAULT_LETTER_PAUSE_UNITS,
    2,
    12,
  );

  const wordPauseUnits =
    config.wordPauseUnits === null
      ? null
      : clamp(config.wordPauseUnits ?? DEFAULT_WORD_PAUSE_UNITS, 6, 30);

  const minimumPressMs = clamp(
    config.minimumPressMs ?? DEFAULT_MINIMUM_PRESS_MS_FAST,
    0,
    500,
  );

  return {
    unitMs,
    dotDashThresholdUnits,
    longHoldThresholdUnits,
    letterPauseUnits,
    wordPauseUnits,
    minimumPressMs,
  };
}

// ---------------------------------------------------------------------------
// defaultTimingConfig
// ---------------------------------------------------------------------------

/**
 * Return the default TimingConfig for the given switch source.
 * All fields are identical across sources except minimumPressMs, which is
 * 30 ms for keyboard/pointer/gamepad and 250 ms for blink.
 */
export function defaultTimingConfig(source: SwitchSource): TimingConfig {
  return {
    unitMs: DEFAULT_UNIT_MS,
    dotDashThresholdUnits: DEFAULT_DOT_DASH_THRESHOLD_UNITS,
    longHoldThresholdUnits: DEFAULT_LONG_HOLD_THRESHOLD_UNITS,
    letterPauseUnits: DEFAULT_LETTER_PAUSE_UNITS,
    wordPauseUnits: DEFAULT_WORD_PAUSE_UNITS,
    minimumPressMs:
      source === "blink"
        ? DEFAULT_MINIMUM_PRESS_MS_BLINK
        : DEFAULT_MINIMUM_PRESS_MS_FAST,
  };
}

// ---------------------------------------------------------------------------
// Internal helper
// ---------------------------------------------------------------------------

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
