import type { TapeEntry } from "../../compose";

/** The tape shows only the last few seconds. */
export const TAPE_WINDOW_MS = 8000;

/** Entries within `windowMs` of `nowMs` and not after it, in their original order. */
export function visibleTapeEntries(
  entries: readonly TapeEntry[],
  nowMs: number,
  windowMs: number = TAPE_WINDOW_MS,
): readonly TapeEntry[] {
  return entries.filter((entry) => entry.timestamp <= nowMs && nowMs - entry.timestamp <= windowMs);
}
