import type { RefObject } from "react";

interface PaperSlipProps {
  /** The message just spoken. */
  readonly text: string;
  /** The conversation log's box. Where it is missing or has no room, the slip fades in place. */
  readonly logRef: RefObject<HTMLElement | null>;
  /** The animation ended: stop showing the slip. */
  readonly onDone: () => void;
}

/**
 * The paper slip: the spoken message lifts from the message line towards the log, which has
 * already shown the entry. It repeats what the log, the live region and the speech already say,
 * so it is hidden from assistive technology, takes no pointer events and covers no scan target.
 * It ends on the animation's own end event, so no timer runs.
 *
 * Switch path: none. The slip is decoration and has no scan target.
 */
export function PaperSlip({ text, logRef, onDone }: PaperSlipProps) {
  // Chosen when the slip mounts, before it paints: with no log to land on it only fades.
  const choose = (node: HTMLElement | null): void => {
    const log = logRef.current;
    node?.classList.toggle("paper-slip--fade", log === null || log.offsetHeight === 0);
  };
  return (
    <p
      className="paper-slip"
      aria-hidden="true"
      data-testid="paper-slip"
      ref={choose}
      onAnimationEnd={onDone}
    >
      {text}
    </p>
  );
}
