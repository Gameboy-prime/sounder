import type { CSSProperties } from "react";
import type { Element } from "../../engine";
import type { TapeEntry } from "../../compose";
import { MorseMarks } from "../shared/MorseMarks";
import { layoutTape } from "./tape-layout";
import { visibleTapeEntries } from "./tape-window";

interface TapeProps {
  readonly entries: readonly TapeEntry[];
  readonly now: number;
  readonly reducedMotion: boolean;
}

interface Group {
  readonly key: number;
  readonly elements: Element[];
  letter?: string;
  rejected?: boolean;
  /** A word space came before this group. */
  startsWord: boolean;
}

/** Elements start a new group at position 1; a letter or a rejection closes the group. */
function groupEntries(entries: readonly TapeEntry[]): Group[] {
  const groups: Group[] = [];
  let current: Group | null = null;
  let spaceBefore = false;
  const open = (key: number, elements: Element[]): Group => {
    const group: Group = { key, elements, startsWord: spaceBefore && groups.length > 0 };
    spaceBefore = false;
    groups.push(group);
    return group;
  };
  entries.forEach((entry, i) => {
    if (entry.kind === "space") {
      spaceBefore = true;
      current = null;
    } else if (entry.kind === "element") {
      if (!current || entry.position === 1) current = open(i, []);
      current.elements.push(entry.element);
    } else {
      if (!current) current = open(i, entry.kind === "rejected" ? [...entry.sequence] : []);
      if (entry.kind === "letter") current.letter = entry.letter;
      else current.rejected = true;
      current = null;
    }
  });
  return groups;
}

/**
 * The paper tape. Each press inks a round dot or a bar; the decoded letter prints beneath
 * when it commits; a rejected sequence is struck through. Only the last few seconds show.
 * A fixed print head sits about 70 percent of the way across: the newest letter is centred on
 * the head, older letters lie to its left and fade out at the left edge, each a letter gap
 * from the next and a word gap where a space came between (see tape-layout.ts). With reduced
 * motion it steps in with no glide.
 *
 * Switch path: none. The tape is information only and has no scan target.
 *
 * The same information is in the polite status line, so the tape is never the only place
 * a result appears.
 */
export function Tape({ entries, now, reducedMotion }: TapeProps) {
  const groups = groupEntries(visibleTapeEntries(entries, now));
  const placed = layoutTape(groups);
  return (
    <section
      aria-label="Paper tape"
      className={`tape${reducedMotion ? " tape--steps" : ""}`}
      data-testid="tape"
    >
      {groups.length === 0 ? <p className="tape__empty">The tape shows what you key.</p> : null}
      <span className="tape__head" aria-hidden="true" data-testid="tape-head" />
      <ol className="tape__strip">
        {groups.map((group, i) => {
          const box = placed[i];
          const style: CSSProperties = box
            ? { left: `calc(var(--tape-head) + ${box.left}px)`, width: `${box.width}px` }
            : {};
          return (
            <li
              key={group.key}
              className={`tape__group${group.rejected ? " is-rejected" : ""}`}
              style={style}
              data-testid="tape-group"
            >
              <MorseMarks sequence={group.elements} struck={group.rejected === true} />
              <span className="tape__letter" data-testid="tape-letter">
                {group.letter ?? (group.rejected ? "?" : "")}
                {group.rejected ? <span className="sr-only"> not a letter</span> : null}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
