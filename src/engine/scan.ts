/**
 * Scan reducer for menu navigation.
 *
 * Tracks the highlighted item in a list and responds to three actions:
 *   - next:   advance with wrap-around
 *   - choose: select the highlighted item
 *   - back:   go back and reset index to 0
 *
 * This is the simplest engine module; it has no dependencies on other modules.
 * No DOM, no React, no external imports, no randomness, no clocks.
 */

import type { ScanState, ScanEvent, ScanResult } from "./types.js";

/**
 * Advance, choose, or go back in a scan list.
 *
 * The index is always in [0, listLength − 1]. For an empty list (listLength
 * 0), next returns unchanged state without throwing.
 */
export function reduce(state: ScanState, event: ScanEvent): ScanResult {
  switch (event.type) {
    case "next": {
      if (state.listLength === 0) return { state };
      const nextIndex = (state.index + 1) % state.listLength;
      return { state: { ...state, index: nextIndex } };
    }

    case "choose": {
      return { state, chosen: state.index };
    }

    case "back": {
      return { state: { ...state, index: 0 }, back: true };
    }
  }
}

/**
 * Update the list length, clamping the index to [0, newLength − 1].
 * Returns index 0 for empty lists.
 * This is a helper, not a reducer event, because list content changes are not
 * switch-driven actions.
 */
export function updateListLength(state: ScanState, newLength: number): ScanState {
  const clampedIndex =
    newLength === 0 ? 0 : Math.min(state.index, newLength - 1);
  return { listLength: newLength, index: clampedIndex };
}
