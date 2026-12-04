/**
 * The four tour illustrations, one per card: small scenes of the real components that play
 * once when a card shows and then rest on their complete frame. Under reduced motion, and for
 * an axe scan or a screenshot, the complete frame is all there is.
 *
 * Pure data and `createTimeline`: no React, no DOM, no clock. Each scene lists the parts it
 * draws so its layout is the same in every frame.
 */

import { createTimeline, EMPTY_FRAME, stillTimeline } from "../shared/demo-timeline";
import type { Keyframe, SceneFrame, ScenePart, Timeline } from "../shared/demo-timeline";
import type { Element } from "../../engine";

export interface Illustration {
  readonly timeline: Timeline;
  readonly parts: readonly ScenePart[];
  /** The one sentence a screen reader hears in place of the picture. */
  readonly label: string;
}

const dots = (count: number): readonly Element[] =>
  Array.from({ length: count }, (): Element => "dot");

/** Card 1: the brass key, and the switches it accepts. Still. */
const KEY_AND_SWITCHES: Illustration = {
  timeline: stillTimeline(EMPTY_FRAME),
  parts: ["key", "switches"],
  label:
    "The brass key, and the switches it accepts: the space bar, a touch on the screen, a game controller, an accessibility switch.",
};

/** Card 2: the hold meter filling from the dot zone into the dash zone, over the tree with E and T lit as the next letters. */
const METER_AND_TREE: Illustration = (() => {
  const frame = (holdMs: number | null): SceneFrame => ({
    ...EMPTY_FRAME,
    holdMs,
    treePath: [],
  });
  const keyframes: Keyframe[] = [
    { atMs: 0, frame: frame(null) },
    { atMs: 800, frame: frame(240) },
    { atMs: 1600, frame: frame(600) },
    { atMs: 2400, frame: frame(1100) },
  ];
  return {
    timeline: createTimeline(keyframes, 6000),
    parts: ["meter", "tree"],
    label:
      "The hold meter filling from the dot zone into the dash zone, above the Morse tree, where E is one dot to the left and T is one dash to the right.",
  };
})();

/** Card 3: four dots on the tape, H in the message, and a suggestion for the rest of the word. */
const PAUSE_AND_LETTER: Illustration = (() => {
  const frame = (inked: number, letter: boolean, suggestion: string | null): SceneFrame => ({
    ...EMPTY_FRAME,
    tape: inked === 0 ? [] : [{ elements: dots(inked), ...(letter ? { letter: "H" } : {}) }],
    message: letter ? "H" : "",
    suggestion,
  });
  const keyframes: Keyframe[] = [
    { atMs: 0, frame: frame(0, false, null) },
    { atMs: 600, frame: frame(1, false, null) },
    { atMs: 1100, frame: frame(2, false, null) },
    { atMs: 1600, frame: frame(3, false, null) },
    { atMs: 2100, frame: frame(4, false, null) },
    { atMs: 3200, frame: frame(4, true, null) },
    { atMs: 4400, frame: frame(4, true, "Hello") },
  ];
  return {
    timeline: createTimeline(keyframes, 8000),
    parts: ["tape", "message", "suggestion"],
    label:
      "Four dots print on the tape and H appears in the message. Sounder then suggests the word Hello.",
  };
})();

/** Card 4: the menu with Speak highlighted, and the line said. */
const MENU_AND_SPOKEN: Illustration = (() => {
  const frame = (menuHighlight: string, spokenLine: string | null): SceneFrame => ({
    ...EMPTY_FRAME,
    menuHighlight,
    spokenLine,
  });
  const keyframes: Keyframe[] = [
    { atMs: 0, frame: frame("Space", null) },
    { atMs: 900, frame: frame("Delete", null) },
    { atMs: 1800, frame: frame("Speak", null) },
    { atMs: 3000, frame: frame("Speak", "Hello") },
  ];
  return {
    timeline: createTimeline(keyframes, 8000),
    parts: ["menu", "spoken"],
    label: "The menu with Speak highlighted, and the message spoken aloud.",
  };
})();

/** In card order. */
export const ILLUSTRATIONS: readonly Illustration[] = [
  KEY_AND_SWITCHES,
  METER_AND_TREE,
  PAUSE_AND_LETTER,
  MENU_AND_SPOKEN,
];
