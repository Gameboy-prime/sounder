interface SuggestionStripProps {
  /** Up to three word suggestions. A later spec fills this; it is empty for now. */
  readonly suggestions?: readonly string[];
}

const MAX_PILLS = 3;

/**
 * A reserved row for up to three suggestion pills, so the layout does not move when the
 * suggestions feature fills it. Empty, it draws nothing.
 *
 * Switch path: none yet. When suggestions arrive they join the action menu's scan list,
 * not this row, so the row has no scan target and no pointer-only control.
 */
export function SuggestionStrip({ suggestions = [] }: SuggestionStripProps) {
  return (
    <section aria-label="Suggestions" className="suggestions" data-testid="suggestions">
      {suggestions.slice(0, MAX_PILLS).map((word) => (
        <span key={word} className="suggestions__pill" data-testid="suggestion-pill">
          {word}
        </span>
      ))}
    </section>
  );
}
