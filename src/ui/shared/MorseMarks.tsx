import type { Element } from "../../engine";

interface MorseMarksProps {
  readonly sequence: readonly Element[];
  /** Strikes the marks through, for a rejected sequence. */
  readonly struck?: boolean;
  readonly className?: string;
}

/**
 * A sequence drawn as shapes: a round dot and a bar. The text equivalent ("dot dash")
 * is for assistive technology, so the shapes themselves are hidden from it.
 */
export function MorseMarks({ sequence, struck = false, className }: MorseMarksProps) {
  const text = sequence.join(" ");
  return (
    <span className={`marks${struck ? " marks--struck" : ""}${className ? ` ${className}` : ""}`}>
      <span aria-hidden="true" className="marks__shapes">
        {sequence.map((element, i) => (
          <span key={i} className={element === "dot" ? "mark mark--dot" : "mark mark--dash"} />
        ))}
      </span>
      <span className="sr-only">{text}</span>
    </span>
  );
}
