import type { Element } from "../../engine";
import { remainingPause } from "./pause-ring";

interface LetterPauseRingProps {
  readonly sequence: readonly Element[];
  /** When the letter pause started, or null when no letter is waiting. */
  readonly startedAt: number | null;
  readonly letterPauseMs: number;
  readonly now: number;
  readonly reducedMotion: boolean;
}

const RADIUS = 13;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/**
 * A small ring at the right end of the meter row that drains while the keyer waits to
 * commit the letter. It is always drawn, so nothing shifts. Its text label says what it is.
 *
 * Switch path: none. The ring is information only and has no scan target.
 */
export function LetterPauseRing({
  sequence,
  startedAt,
  letterPauseMs,
  now,
  reducedMotion,
}: LetterPauseRingProps) {
  const waiting = startedAt !== null && sequence.length > 0;
  const remaining = waiting ? remainingPause(startedAt, letterPauseMs, now, reducedMotion) : 0;
  return (
    <div className="pause-ring" data-waiting={waiting ? "true" : "false"} data-testid="pause-ring">
      <svg
        viewBox="0 0 32 32"
        width="32"
        height="32"
        aria-hidden="true"
        className="pause-ring__svg"
        focusable="false"
      >
        <circle className="pause-ring__track" cx="16" cy="16" r={RADIUS} />
        {waiting ? (
          <circle
            className="pause-ring__arc"
            cx="16"
            cy="16"
            r={RADIUS}
            strokeDasharray={`${(CIRCUMFERENCE * remaining).toFixed(2)} ${CIRCUMFERENCE.toFixed(2)}`}
            transform="rotate(-90 16 16)"
            data-remaining={remaining.toFixed(3)}
          />
        ) : null}
      </svg>
      <span className="pause-ring__text">
        {waiting ? "Letter pause: time left before the letter is committed" : "No letter waiting"}
      </span>
    </div>
  );
}
