/**
 * The Stamp: a small inked mark in brass with the word "Done", printed on a finished lesson's
 * card. Quiet: no score, no animation, no sound, because finishing is not a contest.
 *
 * Switch path: none, and no scan position. It decorates a lesson card, which is the scan item.
 */
export function Stamp() {
  return (
    <span className="stamp" data-testid="stamp">
      Done
    </span>
  );
}
