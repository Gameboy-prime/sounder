import type { Element } from "../../engine";
import { MorseTree } from "../compose/MorseTree";
import type { KeyingScreen } from "./learn-views";
import { TargetCode } from "./TargetCode";

interface KeyingPanelProps {
  readonly keying: KeyingScreen;
  /** The elements keyed so far for the current letter. */
  readonly sequence: readonly Element[];
}

/**
 * The telegraph-school panel of the Guide and the Lessons: one instruction in large type, the
 * target letter very large in IBM Plex Mono with its code drawn as shapes beneath it, the
 * practice word with the keyed letters marked, and the Morse tree with the path to the target
 * lit. A wrong letter shows one calm line and lights the path again; there is no score, no timer
 * and no failure message.
 *
 * Switch path: tap is a dot, hold is a dash, long hold leaves; the learn controller reads every
 * press. Scan position: none, the panel has no list.
 */
export function KeyingPanel({ keying, sequence }: KeyingPanelProps) {
  const { target, word } = keying;
  return (
    <section className="keying" aria-labelledby="learn-title" data-testid="keying-panel">
      <p className="keying__instruction" data-testid="instruction">
        {keying.instruction}
      </p>
      {target ? (
        <div className="keying__target">
          <span
            className="keying__letter"
            data-testid="target-letter"
            aria-hidden={target.letter === null}
          >
            {target.letter ?? ""}
          </span>
          <TargetCode
            code={target.code}
            keyed={target.letter ? sequence.length : 0}
            words={target.words}
          />
        </div>
      ) : null}
      {word ? (
        <p className="keying__word" data-testid="practice-word">
          {[...word.text.toUpperCase()].map((letter, i) => (
            <span
              key={i}
              className={`keying__word-letter${i < word.keyed ? " is-keyed" : i === word.keyed ? " is-current" : ""}`}
            >
              {letter}
            </span>
          ))}
          <span className="sr-only">{`, ${word.keyed} of ${word.text.length} letters keyed`}</span>
        </p>
      ) : null}
      {keying.guidance ? (
        <p className="keying__guidance" data-testid="guidance">
          {keying.guidance}
        </p>
      ) : null}
      {target ? (
        <div className="keying__tree">
          <MorseTree sequence={target.code} />
        </div>
      ) : null}
    </section>
  );
}
