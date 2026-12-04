/**
 * What the operator hears and reads for each keyer output in Compose. Every cue has a text
 * equivalent (one-switch.md rule 7).
 */

import type { CommandCode, KeyerOutput } from "../../engine";
import type { Haptics } from "../../input";
import type { SoundService } from "../../speech";
import type { Announcer } from "../shared/emitter";
import { COMMAND_NAME } from "./command-names";

const COMMAND_ANNOUNCEMENT: Readonly<Record<CommandCode, string>> = {
  "cmd:space": COMMAND_NAME["cmd:space"],
  "cmd:delete-char": "Deleted a letter",
  "cmd:delete-word": "Deleted a word",
  "cmd:speak": COMMAND_NAME["cmd:speak"],
  "cmd:alarm": COMMAND_NAME["cmd:alarm"],
};

export interface KeyerFeedback {
  readonly cue: "letter" | "rejected" | null;
  /** Null when there is nothing to say, or when the composer says it (Speak). */
  readonly announcement: string | null;
  /** A short vibration, for a committed letter. */
  readonly pulse: boolean;
}

const SILENT: KeyerFeedback = { cue: null, announcement: null, pulse: false };

export function keyerFeedback(output: KeyerOutput): KeyerFeedback {
  switch (output.type) {
    case "character":
      return { cue: "letter", announcement: `Letter ${output.value}`, pulse: true };
    case "rejected":
      return { cue: "rejected", announcement: "Not a letter. Try again.", pulse: false };
    case "command":
      return {
        cue: "letter",
        // Speak is announced by what was spoken, or by "Nothing to say".
        announcement: output.value === "cmd:speak" ? null : COMMAND_ANNOUNCEMENT[output.value],
        pulse: false,
      };
    case "space":
      return { cue: null, announcement: COMMAND_NAME["cmd:space"], pulse: false };
    case "element":
    case "long-hold":
      return SILENT;
  }
}

export interface FeedbackOutlets {
  readonly sound: Pick<SoundService, "playLetterCommitted" | "playRejected">;
  readonly haptics?: Pick<Haptics, "letterPulse">;
  readonly announcer: Announcer;
}

/** Plays the cue, the pulse and the words for one output. */
export function giveKeyerFeedback(output: KeyerOutput, outlets: FeedbackOutlets): void {
  const feedback = keyerFeedback(output);
  if (feedback.cue === "letter") outlets.sound.playLetterCommitted();
  if (feedback.cue === "rejected") outlets.sound.playRejected();
  if (feedback.pulse) outlets.haptics?.letterPulse(output.timestamp);
  if (feedback.announcement !== null) outlets.announcer.announce(feedback.announcement);
}
