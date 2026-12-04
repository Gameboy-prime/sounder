import { TOUR_CARD_COUNT } from "./tour-cards";

interface TourProgressProps {
  /** The card showing, 0 to 3. */
  readonly card: number;
}

/**
 * Where the visitor is in the tour: four small marks, the current one filled. A screen reader
 * hears "2 of 4"; the marks are the same shapes as the dots on the tape, never colour alone.
 *
 * Switch path: none. Scan position: none. Information only.
 */
export function TourProgress({ card }: TourProgressProps) {
  return (
    <div
      className="tour-progress"
      role="img"
      aria-label={`${card + 1} of ${TOUR_CARD_COUNT}`}
      data-testid="tour-progress"
    >
      {Array.from({ length: TOUR_CARD_COUNT }, (_, i) => (
        <span
          key={i}
          className={`tour-progress__mark${i === card ? " is-current" : ""}`}
          data-current={i === card ? "true" : "false"}
        />
      ))}
    </div>
  );
}
