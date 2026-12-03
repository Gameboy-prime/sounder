/**
 * The four quiet cues as pitch patterns, so they can be told apart by ear. Each has a visual
 * equivalent on screen (one-switch.md rule 7).
 */

import type { CueName } from "./types";

export interface Note {
  readonly hz: number;
  /** Seconds after the cue starts. */
  readonly at: number;
  readonly duration: number;
}

export const CUE_PATTERNS: Readonly<Record<CueName, readonly Note[]>> = {
  "letter-committed": [{ hz: 880, at: 0, duration: 0.07 }],
  rejected: [
    { hz: 220, at: 0, duration: 0.08 },
    { hz: 165, at: 0.1, duration: 0.12 },
  ],
  "menu-opened": [
    { hz: 523, at: 0, duration: 0.07 },
    { hz: 784, at: 0.09, duration: 0.09 },
  ],
  "item-chosen": [
    { hz: 659, at: 0, duration: 0.06 },
    { hz: 659, at: 0.09, duration: 0.06 },
    { hz: 988, at: 0.18, duration: 0.08 },
  ],
};
