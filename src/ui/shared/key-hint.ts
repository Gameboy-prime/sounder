import type { HoldZone } from "./hold-meter";

/**
 * The gesture line on the brass key. Every screen builds it here from the zone names it already
 * gives the hold meter, so the hint and the meter can never name a gesture differently, and the
 * three gestures always come in the same pattern: tap, hold, hold longer. Only the words for
 * what they do change, because a gesture keys a letter on Compose and moves a list elsewhere.
 * The plain words are for a newcomer; "long hold" stays the name in the code and the docs.
 */
export function keyHint(zoneNames: Readonly<Record<HoldZone, string>>): string {
  const { dot, dash, menu } = zoneNames;
  return `Tap: ${dot.toLowerCase()} · Hold: ${dash.toLowerCase()} · Hold longer: ${menu.toLowerCase()}`;
}
