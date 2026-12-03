/**
 * Scan gestures: what a finished press means in a scan list (one-switch.md).
 *
 *   tap       → next    (move the highlight on)
 *   hold      → choose  (act on the highlighted item)
 *   long hold → back    (go back or close)
 *
 * Built on the engine's `classifyPress`, so a scan list and the keyer always agree on what a
 * press was. In two-switch mode the dot switch is always "tap" and the dash switch always
 * "hold"; a long hold on either is still a long hold, and a press below the minimum press is
 * ignored on either. A `primary` press in two-switch mode is read by its length, as the
 * Compose action menu does today. Pure: no clock, no DOM.
 */

import { classifyPress } from "../../engine";
import type { EffectiveTiming } from "../../engine";
import type { SwitchId } from "../../input";

export type ScanGesture = "next" | "choose" | "back" | "ignored";

export function scanGesture(
  durationMs: number,
  timing: EffectiveTiming,
  twoSwitch: boolean,
  switchId: SwitchId,
): ScanGesture {
  const result = classifyPress(durationMs, timing);
  if (result === "ignored") return "ignored";
  if (result === "long-hold") return "back";
  if (twoSwitch && switchId === "dot") return "next";
  if (twoSwitch && switchId === "dash") return "choose";
  return result === "dot" ? "next" : "choose";
}
