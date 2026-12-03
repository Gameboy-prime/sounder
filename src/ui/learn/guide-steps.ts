/**
 * The guided first minute (settings-and-learn Requirement 24): a dot, a dash, E, T, then H and I,
 * and "Hi" is spoken. Each step is one target of the Lesson_Engine's Guide, with one
 * instruction in large type. Pure.
 */

import type { LessonTarget } from "../../engine";

/** The letters the Guide asks for after the dot and the dash. */
export const GUIDE_LETTERS: readonly string[] = ["E", "T", "H", "I"];
/** What the Guide speaks when H and I are keyed. */
export const GUIDE_WORD = "Hi";
export const GUIDE_DONE = "You said Hi.";
export const DASH_INSTRUCTION = "Hold until the meter reaches Dash, then let go.";

/** The instruction for the Guide's step at `position`. */
export function guideInstruction(position: number): string {
  switch (position) {
    case 0:
      return "Make a dot: tap the switch and let go.";
    case 1:
      return DASH_INSTRUCTION;
    case 2:
      return "Key E. It is one dot.";
    case 3:
      return "Key T. It is one dash.";
    default:
      return "Key H, then I, to say Hi.";
  }
}

/** The step number shown to the operator, 1 to 5 (H and I are one step). */
export function guideStep(position: number): number {
  return Math.min(position, 4) + 1;
}

export const GUIDE_STEP_COUNT = 5;

/** What a wrong press during a step says: the right path is lit again, nothing fails. */
export function guidance(target: LessonTarget, committed: string | null): string {
  if (target.kind === "element") {
    return target.element === "dash" ? DASH_INSTRUCTION : "Tap and let go quickly for a dot.";
  }
  const was = committed === null ? "That was not a letter." : `That was ${committed}.`;
  return `${was} Follow the lit path to ${target.letter}.`;
}
