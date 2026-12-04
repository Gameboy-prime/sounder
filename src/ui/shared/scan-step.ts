/**
 * One tap on a fixed scan list: the next index, wrapping at the end. Built on the engine's
 * scan reducer, so every list scans the same way, and kept out of the controllers so they
 * hold wiring only. Pure.
 */

import { scanReduce } from "../../engine";

export function nextScanIndex(index: number, listLength: number): number {
  return scanReduce({ listLength, index }, { type: "next" }).state.index;
}
