import type { Element } from "../../engine";
import type { TapeEntry } from "../../compose";
import { MorseMarks } from "../shared/MorseMarks";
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
}

/** Elements start a new group at position 1; a letter or a rejection closes the group. */
function groupEntries(entries: readonly TapeEntry[]): Group[] {
  const groups: Group[] = [];
  let current: Group | null = null;
  entries.forEach((entry, i) => {
    if (entry.kind === "element") {
      if (!current || entry.position === 1) {
        current = { key: i, elements: [] };
        groups.push(current);
      }
      current.elements.push(entry.element);
    } else {
      if (!current) {
        current = { key: i, elements: entry.kind === "rejected" ? [...entry.sequence] : [] };
        groups.push(current);
      }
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
 * A fixed print head sits about 70 percent of the way across: the newest mark is at the
 * head, older marks move left and fade out at the left edge. With reduced motion it steps
 * in with no glide.
 *
 * Switch path: none. The tape is information only and has no scan target.
 *
 * The same information is in the polite status line, so the tape is never the only place
 * a result appears.
 */
export function Tape({ entries, now, reducedMotion }: TapeProps) {
  const groups = groupEntries(visibleTapeEntries(entries, now));
  return (
    <section
      aria-label="Paper tape"
      className={`tape${reducedMotion ? " tape--steps" : ""}`}
      data-testid="tape"
    >
      {groups.length === 0 ? <p className="tape__empty">The tape shows what you key.</p> : null}
      <span className="tape__head" aria-hidden="true" data-testid="tape-head" />
      <ol className="tape__strip">
        {groups.map((group) => (
          <li
            key={group.key}
            className={`tape__group${group.rejected ? " is-rejected" : ""}`}
            data-testid="tape-group"
          >
            <MorseMarks sequence={group.elements} struck={group.rejected === true} />
            <span className="tape__letter" data-testid="tape-letter">
              {group.letter ?? (group.rejected ? "?" : "")}
              {group.rejected ? <span className="sr-only"> not a letter</span> : null}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
