/**
 * Press classifier.
 *
 * Maps a press duration in milliseconds to a PressResult using the timings in
 * force (see effectiveTiming). Pure functions with no state.
 *
 * No DOM, no React, no randomness, no clocks.
 */

import type { AdaptiveState, PressResult, TimingConfig } from "./types.js";
import { effectiveTiming } from "./effective-timing.js";
import type { EffectiveTiming } from "./effective-timing.js";

/**
 * Classify a press duration against already-resolved timings.
 *
 * The four outcomes are mutually exclusive and exhaustive:
 *
 *   duration < minimumPressMs                       → "ignored"
 *   minimumPressMs ≤ duration < dotDashThresholdMs  → "dot"
 *   dotDashThresholdMs ≤ duration < longHoldMs      → "dash"
 *   duration ≥ longHoldThresholdMs                  → "long-hold"
 *
 * The keyer resolves timings once per event and calls this directly.
 */
export function classifyPress(
  durationMs: number,
  timing: EffectiveTiming,
): PressResult {
  if (durationMs < timing.minimumPressMs) return "ignored";
  if (durationMs < timing.dotDashThresholdMs) return "dot";
  if (durationMs < timing.longHoldThresholdMs) return "dash";
  return "long-hold";
}

/**
 * Classify a press duration against a TimingConfig and, optionally, the
 * adaptive state for the same switch source. With no adaptive state, or before
 * a split has been accepted, the configured timings apply.
 */
export function classify(
  durationMs: number,
  config: TimingConfig,
  adaptive: AdaptiveState | null = null,
): PressResult {
  return classifyPress(durationMs, effectiveTiming(config, adaptive));
}
