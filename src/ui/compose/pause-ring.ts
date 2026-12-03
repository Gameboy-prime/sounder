/** The share of the letter pause still left, 0 to 1. Whole quarters under reduced motion. */
export function remainingPause(
  startedAt: number,
  letterPauseMs: number,
  now: number,
  reducedMotion: boolean,
): number {
  const raw =
    letterPauseMs <= 0 ? 0 : Math.min(1, Math.max(0, 1 - (now - startedAt) / letterPauseMs));
  return reducedMotion ? Math.ceil(raw * 4) / 4 : raw;
}
