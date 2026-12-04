/**
 * Order statistics for the suggestion engine performance test (`suggest.perf.test.ts`).
 * Imported only by tests, so it is not part of the app bundle.
 */

/**
 * Nearest-rank percentile: the element at index `min(n - 1, floor(n × p))` of an ascending
 * copy of `values`. The input is not modified.
 *
 * @throws RangeError when `values` is empty or `p` is outside [0, 1].
 */
export function percentile(values: readonly number[], p: number): number {
  if (values.length === 0) throw new RangeError("percentile: values must not be empty");
  if (!(p >= 0 && p <= 1)) throw new RangeError(`percentile: p must be in [0, 1], got ${p}`);
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] as number;
}

export interface TimingSummary {
  readonly count: number;
  readonly median: number;
  readonly p99: number;
}

/** The count, median and 99th percentile of a list of call times. */
export function summarise(times: readonly number[]): TimingSummary {
  return { count: times.length, median: percentile(times, 0.5), p99: percentile(times, 0.99) };
}
