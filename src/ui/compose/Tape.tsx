import { useRef } from "react";
import type { CSSProperties } from "react";
import type { TapeEntry } from "../../compose";
import { MorseMarks } from "../shared/MorseMarks";
import { emptyTapeText } from "../shared/keyboard-detection";
import { usePressControl } from "../shared/usePressControl";
import { COMMAND_NAME } from "./command-names";
import { layoutTape } from "./tape-layout";
import { stampedGroupKey, visibleTapeGroups } from "./tape-window";
import type { TapeGroup } from "./tape-window";
import { useTapeLabelWidths } from "./use-tape-label-widths";

interface TapeProps {
  readonly entries: readonly TapeEntry[];
  readonly now: number;
  readonly reducedMotion: boolean;
  /** What an empty tape says. Default: what to press, for the device in use. */
  readonly emptyText?: string;
}

/** A letter prints as itself, a command as its lower-case name, and a rejection as "?". */
function labelText(group: TapeGroup): string {
  if (group.letter !== undefined) return group.letter;
  if (group.command !== undefined) return COMMAND_NAME[group.command].toLowerCase();
  return group.rejected ? "?" : "";
}

/**
 * The paper tape. Each press inks a round dot or a bar; the decoded letter, or the name of a
 * command keyed as Morse, prints beneath when it commits; a rejected sequence is struck
 * through. Only the last few seconds show, and a letter's marks and label come and go together.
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
export function Tape({ entries, now, reducedMotion, emptyText }: TapeProps) {
  const strip = useRef<HTMLOListElement>(null);
  const control = usePressControl(null);
  const emptyLine = emptyText ?? emptyTapeText(control);
  const groups = visibleTapeGroups(entries, now);
  // The stamp is a moment, so it is absent under reduced motion rather than shortened.
  const stamped = reducedMotion ? null : stampedGroupKey(groups);
  const labelWidths = useTapeLabelWidths(strip, groups.map((group) => group.key).join(","));
  const placed = layoutTape(
    groups.map((group) => {
      const labelWidth = labelWidths.get(group.key);
      return {
        elements: group.elements,
        startsWord: group.startsWord,
        ...(labelWidth === undefined ? {} : { labelWidth }),
      };
    }),
  );
  return (
    <section
      aria-label="Paper tape"
      className={`tape${reducedMotion ? " tape--steps" : ""}`}
      data-testid="tape"
    >
      {groups.length === 0 ? <p className="tape__empty">{emptyLine}</p> : null}
      <span className="tape__head" aria-hidden="true" data-testid="tape-head" />
      <ol className="tape__strip" ref={strip}>
        {groups.map((group, i) => {
          const box = placed[i];
          const style: CSSProperties = box
            ? { left: `calc(var(--tape-head) + ${box.left}px)`, width: `${box.width}px` }
            : {};
          return (
            <li
              key={group.key}
              className={`tape__group${group.rejected ? " is-rejected" : ""}${group.key === stamped ? " ink-stamp" : ""}`}
              style={style}
              data-testid="tape-group"
            >
              <MorseMarks sequence={group.elements} struck={group.rejected === true} />
              <span className="tape__letter" data-testid="tape-letter" data-label-key={group.key}>
                {labelText(group)}
                {group.rejected ? <span className="sr-only"> not a letter</span> : null}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
