/**
 * effectiveTiming — resolve the timings actually in force in milliseconds.
 *
 * Before the adaptive module has accepted a split the timings come directly
 * from config. After a split has been accepted, every unit-based timing
 * scales with the adaptive unit estimate, and the dot/dash threshold comes
 * from the adaptive threshold.
 *
 * "Split accepted" is the explicit adaptive.calibrated flag.
 *
 * The classifier and keyer must call this function instead of reading
 * config fields directly. The UI reads it too, to draw the hold-meter zones.
 *
 * No DOM, no React, no external imports, no randomness, no clocks.
 */

import type { TimingConfig, AdaptiveState } from "./types.js";

/** All timing values in milliseconds, fully resolved. */
export interface EffectiveTiming {
  /** Resolved unit in ms (adaptive estimate or config.unitMs). */
  unitMs: number;
  /** Dot/dash threshold in ms. */
  dotDashThresholdMs: number;
  /** Long-hold threshold in ms. */
  longHoldThresholdMs: number;
  /** Letter-pause threshold in ms. */
  letterPauseMs: number;
  /** Word-pause threshold in ms, or null if word pause is disabled. */
  wordPauseMs: number | null;
  /** Minimum press duration in ms. */
  minimumPressMs: number;
}

/**
 * Return the timings actually in force.
 *
 * @param config   The current (clamped) TimingConfig.
 * @param adaptive The current AdaptiveState, or null if adaptation is off.
 *
 * When adaptive is non-null and calibrated, every unit-based timing scales with the adaptive unit, and the dot/dash threshold
 * is taken from adaptive.threshold. minimumPressMs never scales (it is a fixed
 * hardware filter, not a Morse-timing parameter).
 */
export function effectiveTiming(
  config: TimingConfig,
  adaptive: AdaptiveState | null,
): EffectiveTiming {
  const learned = adaptive !== null && adaptive.calibrated ? adaptive : null;

  const unitMs = learned !== null ? learned.unitEstimate : config.unitMs;

  const dotDashThresholdMs =
    learned !== null
      ? learned.threshold
      : config.dotDashThresholdUnits * config.unitMs;

  const longHoldThresholdMs = config.longHoldThresholdUnits * unitMs;
  const letterPauseMs = config.letterPauseUnits * unitMs;
  const wordPauseMs =
    config.wordPauseUnits !== null ? config.wordPauseUnits * unitMs : null;

  return {
    unitMs,
    dotDashThresholdMs,
    longHoldThresholdMs,
    letterPauseMs,
    wordPauseMs,
    minimumPressMs: config.minimumPressMs, // hardware filter, never scales
  };
}
