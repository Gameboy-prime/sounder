/**
 * The Stamp: a small inked mark in brass with the word "Done", printed on a finished lesson's
 * card. Quiet: no score, no animation, no sound (Requirement 29.2).
 *
 * Switch path: none, and no scan position. It decorates a Lesson_Card, which is the scan item.
 */
export function Stamp() {
  return (
    <span className="stamp" data-testid="stamp">
      Done
    </span>
  );
}
