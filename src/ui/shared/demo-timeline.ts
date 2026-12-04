/**
 * Scenes: short pictures built from the app's real components, driven by a pure timeline.
 *
 * A scene is a function of elapsed time. The Welcome demonstration and the four tour
 * illustrations all use it, so the connectors that play them only read the clock and ask for
 * `frameAt`. Nothing here reads a clock or schedules anything.
 *
 * Every scene ends on a complete frame (`completedFrame`) and rests there before it loops, so a
 * still picture (reduced motion, a screenshot, an axe scan) shows the whole idea. Keyframes are
 * spaced so that no more than three changes fall in any one second, which keeps a scene calm
 * and well inside the limit of three flashes a second (one-switch.md).
 *
 * Plain TypeScript. No React, no DOM, no other `src/` folder but the engine's types.
 */

import type { Element } from "../../engine";

/** What a scene draws, from the app's real components. A scene lists its parts so its layout is the same in every frame. */
export type ScenePart =
  "tape" | "message" | "spoken" | "key" | "meter" | "tree" | "suggestion" | "menu" | "switches";

/** A group on the tape: the elements of one letter, and the letter once it has committed. */
interface SceneTapeGroup {
  readonly elements: readonly Element[];
  readonly letter?: string;
}

/** One drawn frame of a scene: the inputs of the real components, and nothing else. */
export interface SceneFrame {
  readonly tape: readonly SceneTapeGroup[];
  /** The message line text. */
  readonly message: string;
  /** Whether the brass key is down. */
  readonly keyPressed: boolean;
  /** The line shown as spoken, or null before it is said. */
  readonly spokenLine: string | null;
  /** How long the switch has been held, for the hold meter, or null when it is up. */
  readonly holdMs: number | null;
  /** The path lit on the Morse tree, or null when the scene shows no tree. */
  readonly treePath: readonly Element[] | null;
  /** The suggestion offered under the message, or null. */
  readonly suggestion: string | null;
  /** The label highlighted in the action menu, or null when the scene shows no menu. */
  readonly menuHighlight: string | null;
}

/** A frame with nothing drawn, for a scene to build on. */
export const EMPTY_FRAME: SceneFrame = {
  tape: [],
  message: "",
  keyPressed: false,
  spokenLine: null,
  holdMs: null,
  treePath: null,
  suggestion: null,
  menuHighlight: null,
};

export interface Timeline {
  /** The whole loop in ms: the scene, then its rest on the completed frame. */
  readonly periodMs: number;
  /** When the scene first reaches its completed frame, in ms from the start. */
  readonly playMs: number;
  /** The frame at `elapsedMs` (0 or more); the scene repeats every `periodMs`. */
  frameAt(elapsedMs: number): SceneFrame;
  /** The complete picture, shown at rest and in place of motion when motion is reduced. */
  readonly completedFrame: SceneFrame;
}

/** A frame that starts at `atMs` and holds until the next keyframe. */
export interface Keyframe {
  readonly atMs: number;
  readonly frame: SceneFrame;
}

/**
 * A timeline from keyframes in time order. The first starts at 0; the last is the completed
 * frame and holds until `periodMs`, then the scene starts again.
 */
export function createTimeline(keyframes: readonly Keyframe[], periodMs: number): Timeline {
  const last = keyframes[keyframes.length - 1];
  if (!last || keyframes[0]?.atMs !== 0 || periodMs <= last.atMs) {
    throw new Error("A timeline needs a keyframe at 0 and a period longer than its last keyframe.");
  }
  return {
    periodMs,
    playMs: last.atMs,
    completedFrame: last.frame,
    frameAt(elapsedMs) {
      const t = ((Math.max(0, elapsedMs) % periodMs) + periodMs) % periodMs;
      let frame = keyframes[0]?.frame ?? EMPTY_FRAME;
      for (const keyframe of keyframes) {
        if (keyframe.atMs > t) break;
        frame = keyframe.frame;
      }
      return frame;
    },
  };
}

/** A scene that never changes: one frame, shown from the start. */
export function stillTimeline(frame: SceneFrame): Timeline {
  return createTimeline([{ atMs: 0, frame }], 1000);
}

/** The Welcome demonstration: four taps write H, a pause, two taps write I, and it is said. */
const TAP_DOWN_MS = 340;
const TAP_GAP_MS = 340;
const FIRST_TAP_AT_MS = 800;
const LETTER_H_AT_MS = 4200;
const SECOND_WORD_AT_MS = 5200;
const LETTER_I_AT_MS = 7200;
const SPOKEN_AT_MS = 8400;
const DEMO_PERIOD_MS = 12000;

function dots(count: number): readonly Element[] {
  return Array.from({ length: count }, (): Element => "dot");
}

/** Keyframes for `count` taps starting at `startMs`: the key goes down, then up and the tape inks. */
function tapKeyframes(
  startMs: number,
  count: number,
  before: readonly SceneTapeGroup[],
  frame: (tape: readonly SceneTapeGroup[], keyPressed: boolean) => SceneFrame,
): Keyframe[] {
  const keyframes: Keyframe[] = [];
  for (let tap = 0; tap < count; tap++) {
    const downAt = startMs + tap * (TAP_DOWN_MS + TAP_GAP_MS);
    const inked: readonly SceneTapeGroup[] = [...before, { elements: dots(tap + 1) }];
    const previous: readonly SceneTapeGroup[] =
      tap === 0 ? before : [...before, { elements: dots(tap) }];
    keyframes.push({ atMs: downAt, frame: frame(previous, true) });
    keyframes.push({ atMs: downAt + TAP_DOWN_MS, frame: frame(inked, false) });
  }
  return keyframes;
}

export function createDemoTimeline(): Timeline {
  const frame = (
    tape: readonly SceneTapeGroup[],
    message: string,
    keyPressed: boolean,
    spokenLine: string | null = null,
  ): SceneFrame => ({ ...EMPTY_FRAME, tape, message, keyPressed, spokenLine });

  const hGroup: SceneTapeGroup = { elements: dots(4), letter: "H" };
  const iGroup: SceneTapeGroup = { elements: dots(2), letter: "I" };

  return createTimeline(
    [
      { atMs: 0, frame: frame([], "", false) },
      ...tapKeyframes(FIRST_TAP_AT_MS, 4, [], (tape, pressed) => frame(tape, "", pressed)),
      { atMs: LETTER_H_AT_MS, frame: frame([hGroup], "H", false) },
      ...tapKeyframes(SECOND_WORD_AT_MS, 2, [hGroup], (tape, pressed) => frame(tape, "H", pressed)),
      { atMs: LETTER_I_AT_MS, frame: frame([hGroup, iGroup], "Hi", false) },
      { atMs: SPOKEN_AT_MS, frame: frame([hGroup, iGroup], "Hi", false, "Hi") },
    ],
    DEMO_PERIOD_MS,
  );
}
