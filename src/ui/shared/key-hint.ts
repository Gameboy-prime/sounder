import type { HoldZone } from "./hold-meter";

/**
 * The line under the brass key. Every screen builds it here from the zone names it already
 * gives the hold meter, so the hint and the meter can never name a gesture differently, and the
 * three gestures always come in the same pattern: tap, hold, long hold. Only the words for what
 * they do change, because a gesture keys a letter on Compose and moves a list elsewhere.
 */
export function keyHint(zoneNames: Readonly<Record<HoldZone, string>>): string {
  const { dot, dash, menu } = zoneNames;
  return `Tap ${dot.toLowerCase()} · Hold ${dash.toLowerCase()} · Long hold ${menu.toLowerCase()}`;
}
