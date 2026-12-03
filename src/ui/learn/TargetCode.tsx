import type { Element } from "../../engine";

interface TargetCodeProps {
  readonly code: readonly Element[];
  /** How many of the code's elements the operator has keyed so far. */
  readonly keyed: number;
  /** The code in words, for assistive technology ("dot dash"). */
  readonly words: string;
}

/**
 * A target letter's code drawn as shapes, a circle for a dot and a bar for a dash, never
 * punctuation (design-language.md). Elements already keyed are inked; the next one is outlined
 * in the signal colour, which also marks it by a thicker outline, so colour is not the only cue.
 *
 * Switch path: none, and no scan position. It is information only.
 */
export function TargetCode({ code, keyed, words }: TargetCodeProps) {
  return (
    <span className="target-code" data-testid="target-code">
      <span className="target-code__shapes" aria-hidden="true">
        {code.map((element, i) => {
          const state = i < keyed ? "keyed" : i === keyed ? "current" : "waiting";
          return (
            <span
              key={i}
              className={`target-code__mark target-code__mark--${element} is-${state}`}
              data-element={element}
            />
          );
        })}
      </span>
      <span className="sr-only">{words}</span>
    </span>
  );
}
