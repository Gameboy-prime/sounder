/** Words per minute for a unit, by the PARIS standard (unit in ms = 1200 / wpm). */
export function wordsPerMinute(unitMs: number): number {
  return unitMs > 0 ? Math.round(1200 / unitMs) : 0;
}
