/**
 * Adaptive timing module.
 *
 * Maintains a rolling history of press durations per switch source and
 * estimates the operator's base unit (= typical dot duration) using a
 * gap-clustering algorithm on the history window.
 *
 * Key design decisions:
 * - Clustering on raw durations avoids the chicken-and-egg problem of
 *   partitioning by the current threshold.
 * - Medians rather than means so one tremor spike barely moves the estimate.
 * - No step limit: medians provide natural robustness (Property 4.7), and
 *   removing the limit ensures the 12-press convergence guarantee holds
 *   exactly, regardless of starting unit.
 * - Threshold = geometric mean of dot-cluster median and dash-cluster median,
 *   which tracks the operator's real dot/dash ratio instead of assuming a
 *   fixed 1.5× multiplier.
 * - MIN_MEDIAN_RATIO = 1.6: with dashes at 2.2× dots and 15% jitter, the
 *   worst-case median ratio is about 1.63, so 1.8 was too tight.
 * - Only dot and dash presses enter the history; the caller must filter out
 *   "ignored" and "long-hold" presses before calling updateAdaptive.
 *
 * No DOM, no React, no external imports, no randomness, no clocks.
 */

import type { AdaptiveState, TimingConfig } from "./types.js";

/** Maximum number of press durations to retain. */
export const MAX_HISTORY = 20;

/** Minimum ratio between adjacent sorted durations to accept as a cluster split. */
const MIN_SPLIT_RATIO = 1.5;

/**
 * Minimum ratio between dash-cluster median and dot-cluster median to accept
 * the split. Set to 1.6 because with dashes at 2.2× dots and 15% jitter the
 * worst-case observed median ratio is ~1.63.
 */
const MIN_MEDIAN_RATIO = 1.6;

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Return the initial AdaptiveState derived from a TimingConfig.
 * unitEstimate is config.unitMs; threshold is dotDashThresholdUnits × unitMs
 * (the configured static threshold, before any learning has happened).
 */
export function resetAdaptive(config: TimingConfig): AdaptiveState {
  return {
    history: [],
    unitEstimate: config.unitMs,
    threshold: config.dotDashThresholdUnits * config.unitMs,
    calibrated: false,
  };
}

/**
 * Add one press duration to the history and recompute the unit estimate.
 *
 * @param state       Current adaptive state.
 * @param durationMs  Duration in ms. Must be a dot or dash press; ignored and
 *                    long-hold presses must not be passed here.
 * @param config      Current timing config (for clamping bounds).
 * @param enabled     When false, returns state unchanged.
 */
export function updateAdaptive(
  state: AdaptiveState,
  durationMs: number,
  _config: TimingConfig,
  enabled: boolean,
): AdaptiveState {
  if (!enabled) return state;

  // Append and trim history (insertion order preserved for caller inspection)
  const history = [...state.history, durationMs].slice(-MAX_HISTORY);

  const result = clusterAndEstimate(history);
  if (result === null) {
    // Not enough data or no clear bimodal gap — keep existing estimates
    return { ...state, history };
  }

  return {
    history,
    unitEstimate: result.unitEstimate,
    threshold: result.threshold,
    calibrated: true,
  };
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

interface ClusterResult {
  unitEstimate: number;
  threshold: number;
}

function clusterAndEstimate(
  history: readonly number[],
): ClusterResult | null {
  if (history.length < 6) return null; // need at least 3 dots + 3 dashes

  // Sort a working copy (history field retains insertion order)
  const sorted = [...history].sort((a, b) => a - b);

  // Find the split index i* that maximises ratio sorted[i+1] / sorted[i]
  let splitIndex = -1;
  let bestRatio = -Infinity;
  for (let i = 0; i < sorted.length - 1; i++) {
    if (sorted[i] === 0) continue; // avoid division by zero
    const ratio = sorted[i + 1] / sorted[i];
    if (ratio > bestRatio) {
      bestRatio = ratio;
      splitIndex = i;
    }
  }

  // Reject if the best gap is not a clear bimodal split
  if (splitIndex < 0 || bestRatio < MIN_SPLIT_RATIO) return null;

  // Partition into dot and dash clusters
  const dots = sorted.slice(0, splitIndex + 1);
  const dashes = sorted.slice(splitIndex + 1);

  // Cluster size guard: need ≥3 of each
  if (dots.length < 3 || dashes.length < 3) return null;

  // Compute medians
  const dotMedian = median(dots);
  const dashMedian = median(dashes);

  // Median ratio guard
  if (dotMedian === 0 || dashMedian / dotMedian < MIN_MEDIAN_RATIO) return null;

  // Unit estimate = dot cluster median, clamped to [60, 1200]
  const newUnit = clamp(dotMedian, 60, 1200);

  // Threshold = geometric mean of dot and dash medians, then clamped.
  // This places the boundary proportionally between the two clusters,
  // tracking the operator's real ratio rather than assuming a fixed 1.5×.
  const rawThreshold = Math.sqrt(dotMedian * dashMedian);
  const threshold = clamp(rawThreshold, newUnit * 1.1, newUnit * 3.0);

  return { unitEstimate: newUnit, threshold };
}

/** Compute the median of an already-sorted array. */
function median(sorted: number[]): number {
  const n = sorted.length;
  if (n === 0) return 0;
  const mid = Math.floor(n / 2);
  return n % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
