/**
 * Applies inputs to the session's composer and carries out what the composer reports: speak a
 * message (and teach it to the suggestions), say there was nothing to say, or raise the alarm.
 */

import { composerReduce } from "../../compose";
import type { ComposerEvent, ComposerInput, Session } from "../../compose";
import type { Speaker } from "../../speech";
import type { Announcer } from "../shared/emitter";
import type { WallClock } from "../shared/wall-clock";
import type { SuggestionService } from "./suggestion-service";

export interface ComposerLinkDeps {
  readonly session: Pick<Session, "getComposer" | "setComposer">;
  readonly wallClock: WallClock;
  readonly speaker: Pick<Speaker, "speak">;
  readonly announcer: Announcer;
  /** Learns from spoken messages; absent when no suggestion service is wired. */
  readonly suggestions?: Pick<SuggestionService, "learn">;
  onNothingToSay(): void;
  onAlarm(): void;
  /** A message was spoken. */
  onSpoken?(): void;
}

export function createComposerLink(deps: ComposerLinkDeps): (input: ComposerInput) => void {
  function carryOut(event: ComposerEvent): void {
    switch (event.type) {
      case "spoken":
        deps.speaker.speak(event.text);
        deps.announcer.announce(`Spoken: ${event.text}`);
        deps.suggestions?.learn(event.text);
        deps.onSpoken?.();
        break;
      case "nothing-to-say":
        deps.onNothingToSay();
        deps.announcer.announce("Nothing to say");
        break;
      case "alarm-requested":
        deps.onAlarm();
        break;
      case "phrase-spoken":
        // Logged by the phrases controller; Compose neither speaks nor teaches it.
        break;
    }
  }

  return (input) => {
    const result = composerReduce(deps.session.getComposer(), input, deps.wallClock.now());
    deps.session.setComposer(result.state);
    for (const event of result.events) carryOut(event);
  };
}
