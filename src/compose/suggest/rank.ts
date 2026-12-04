/**
 * Completion ranking.
 *
 * Score = 2·ln(1 + count) − ln(rank + 1), higher first. Compared without floating point:
 * `a` comes before `b` when (rank_a + 1)·(1 + c_b)² < (rank_b + 1)·(1 + c_a)², with counts
 * capped at COUNT_CAP and ranks clamped to [0, ABSENT_RANK], so every product stays below
 * 2^53 and the comparison is exact. Ties: rank ascending, then plain code-unit order.
 */

/** Rank given to words not in the word list, and to every word before the index loads. */
export const ABSENT_RANK = 20_000;
/** Counts above this score as the cap (keeps the products exact). */
export const COUNT_CAP = 100_000;

export interface Candidate {
  readonly text: string;
  /** 0-based word list rank, or ABSENT_RANK. */
  readonly rank: number;
  /** Learned vocabulary count, 0 when never spoken. */
  readonly count: number;
}

function clampRank(rank: number): number {
  if (!Number.isFinite(rank) || rank > ABSENT_RANK) return ABSENT_RANK;
  return rank < 0 ? 0 : Math.floor(rank);
}

function clampCount(count: number): number {
  if (!Number.isFinite(count) || count < 0) return 0;
  return Math.min(COUNT_CAP, Math.floor(count));
}

/** Negative when `a` ranks before `b`. A total order: score, then rank, then code-unit order. */
export function compareCandidates(a: Candidate, b: Candidate): number {
  const rankA = clampRank(a.rank);
  const rankB = clampRank(b.rank);
  const countA = clampCount(a.count);
  const countB = clampCount(b.count);
  const left = (rankA + 1) * (1 + countB) * (1 + countB);
  const right = (rankB + 1) * (1 + countA) * (1 + countA);
  if (left !== right) return left < right ? -1 : 1;
  if (rankA !== rankB) return rankA < rankB ? -1 : 1;
  if (a.text === b.text) return 0;
  return a.text < b.text ? -1 : 1;
}
