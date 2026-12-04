import type { TapeEntry } from "../../compose";
import type { CommandCode, Element } from "../../engine";

/** The tape shows only the last few seconds. */
const TAPE_WINDOW_MS = 8000;

/** What was keyed for one letter: its marks and the label that closed it, if any. */
export interface TapeGroup {
  /** The index of the group's first entry, which stays the same as the tape grows. */
  readonly key: number;
  readonly elements: readonly Element[];
  readonly letter?: string;
  readonly command?: CommandCode;
  readonly rejected?: boolean;
  /** A word space came before this group. */
  readonly startsWord: boolean;
  /** The time of the group's newest entry. */
  readonly newest: number;
}

type DraftGroup = { -readonly [K in keyof TapeGroup]: TapeGroup[K] } & { elements: Element[] };

/**
 * Elements start a new group at position 1. A letter, a command or a rejection closes the
 * group, and a space only marks that the next group starts a word.
 */
function groupEntries(entries: readonly TapeEntry[]): TapeGroup[] {
  const groups: DraftGroup[] = [];
  let current: DraftGroup | null = null;
  let spaceBefore = false;
  const open = (key: number, elements: Element[]): DraftGroup => {
    const group: DraftGroup = {
      key,
      elements,
      startsWord: spaceBefore && groups.length > 0,
      newest: Number.NEGATIVE_INFINITY,
    };
    spaceBefore = false;
    groups.push(group);
    return group;
  };
  entries.forEach((entry, i) => {
    if (entry.kind === "space") {
      spaceBefore = true;
      current = null;
      return;
    }
    if (entry.kind === "element") {
      if (!current || entry.position === 1) current = open(i, []);
      current.elements.push(entry.element);
    } else {
      current ??= open(i, entry.kind === "rejected" ? [...entry.sequence] : []);
      if (entry.kind === "letter") current.letter = entry.letter;
      else if (entry.kind === "command") current.command = entry.command;
      else current.rejected = true;
    }
    current.newest = Math.max(current.newest, entry.timestamp);
    if (entry.kind !== "element") current = null;
  });
  return groups;
}

/**
 * The letters to draw: whole groups whose newest entry is within `windowMs` of `nowMs` and not
 * after it, oldest first. A group is kept or dropped as one, so a letter's marks and its label
 * always appear and leave together.
 */
export function visibleTapeGroups(
  entries: readonly TapeEntry[],
  nowMs: number,
  windowMs: number = TAPE_WINDOW_MS,
): readonly TapeGroup[] {
  return groupEntries(entries).filter(
    (group) => group.newest <= nowMs && nowMs - group.newest <= windowMs,
  );
}

/**
 * The one group that settles onto the tape with the ink stamp: the newest, once its letter or
 * command has printed. A rejected sequence keeps its struck-through look and is never stamped,
 * and a group still being keyed has no label to stamp yet. Null when nothing qualifies.
 */
export function stampedGroupKey(groups: readonly TapeGroup[]): number | null {
  const newest = groups.at(-1);
  if (!newest || newest.rejected === true) return null;
  return newest.letter !== undefined || newest.command !== undefined ? newest.key : null;
}
