/**
 * What a keyer output means in a Guide or a Lesson, and which cue the operator hears for it.
 * A lesson asks for letters, so a command code is a wrong answer, except SOS, which raises the
 * alarm on every screen.
 */

import type { KeyerOutput, LessonEvent } from "../../engine";

export interface LessonStep {
  readonly event: LessonEvent;
  readonly cue: "letter" | "rejected" | null;
}

/** The lesson event and cue for an output, "alarm" for keyed SOS, or null to ignore it. */
export function lessonEventFor(output: KeyerOutput): LessonStep | "alarm" | null {
  switch (output.type) {
    case "element":
      return { event: { type: "element", value: output.value }, cue: null };
    case "character":
      return { event: { type: "letter", value: output.value }, cue: "letter" };
    case "command":
      if (output.value === "cmd:alarm") return "alarm";
      return { event: { type: "wrong" }, cue: "rejected" };
    case "rejected":
      return { event: { type: "wrong" }, cue: "rejected" };
    case "long-hold":
      return { event: { type: "back" }, cue: null };
    case "space":
      // A lesson is about letters, so a word pause neither helps nor counts against it.
      return null;
  }
}
