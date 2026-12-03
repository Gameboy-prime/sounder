/**
 * How many suggestion pills fit in one row, in rank order (Requirement 12.4). Pure.
 */
export function visiblePillCount(
  rowWidth: number,
  pillWidths: readonly number[],
  gap: number,
): number {
  let used = 0;
  let count = 0;
  for (const width of pillWidths) {
    const next = used + (count > 0 ? gap : 0) + width;
    if (next > rowWidth) break;
    used = next;
    count++;
  }
  return count;
}
