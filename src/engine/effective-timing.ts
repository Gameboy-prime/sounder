/**
 * effectiveTiming — resolve the timings actually in force in milliseconds.
 *
 * Before the adaptive module has accepted a split the timings come directly
 * from config. After a split has been accepted, the engine uses Farnsworth
 * spacing:
 *
 * - How presses are read follows the operator in both directions: the unit is
 *   the adaptive unit estimate and the dot/dash threshold is the adaptive
 *   threshold.
 * - How long the operator may pause or hold does not rush them: the long hold,
 *   letter pause and word pause are their configured units times the larger of
 *   the unit estimate and the configured unit. A slower operator gets longer
 *   pauses; a faster one never gets pauses shorter than the configured values,
 *   so quick presses never rush the operator. A faster operator shortens them in Settings.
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
  /** Long-hold threshold in ms. Never below its configured value. */
  longHoldThresholdMs: number;
  /** Letter-pause threshold in ms. Never below its configured value. */
  letterPauseMs: number;
  /**
   * Word-pause threshold in ms, or null if word pause is disabled.
   * Never below its configured value.
   */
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
 * When adaptive is non-null and calibrated, unitMs is adaptive.unitEstimate
 * and dotDashThresholdMs is adaptive.threshold, so presses are read at the
 * operator's speed. The long hold, letter pause and word pause are their
 * configured units times max(adaptive.unitEstimate, config.unitMs)
 * (Farnsworth spacing): adaptation may lengthen them, never shorten them.
 * minimumPressMs never adapts (it is a fixed hardware filter, not a
 * Morse-timing parameter).
 */
export function effectiveTiming(
  config: TimingConfig,
  adaptive: AdaptiveState | null,
): EffectiveTiming {
  const learned = adaptive !== null && adaptive.calibrated ? adaptive : null;

  const unitMs = learned !== null ? learned.unitEstimate : config.unitMs;

  const dotDashThresholdMs =
    learned !== null ? learned.threshold : config.dotDashThresholdUnits * config.unitMs;

  // Pause floor: pauses and the long hold never drop below their configured
  // values, however fast the operator's presses are.
  const pauseUnitMs = Math.max(unitMs, config.unitMs);

  const longHoldThresholdMs = config.longHoldThresholdUnits * pauseUnitMs;
  const letterPauseMs = config.letterPauseUnits * pauseUnitMs;
  const wordPauseMs = config.wordPauseUnits !== null ? config.wordPauseUnits * pauseUnitMs : null;

  return {
    unitMs,
    dotDashThresholdMs,
    longHoldThresholdMs,
    letterPauseMs,
    wordPauseMs,
    minimumPressMs: config.minimumPressMs, // hardware filter, never adapts
  };
}
