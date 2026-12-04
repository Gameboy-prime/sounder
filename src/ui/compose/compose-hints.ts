/**
 * Connects the first-session hint sequence to Compose: feeds it what the operator has done,
 * keeps the store told which hints are done, and says a hint that has just started to show once,
 * through a live region of its own, so the status line keeps showing the press and a screen
 * reader hears each hint one time and not again on later presses.
 *
 * The controller calls `feed` from events it already detects (a committed letter, a word, new
 * suggestions, the menu opening, Phrases, a spoken message), never from the switch-down
 * handler, so a press is never delayed by a hint.
 */

import { ALL_DONE } from "../../state";
import type { HintStore } from "../../state";
import type { LiveAnnouncement } from "../shared/announce";
import { createAnnouncer } from "../shared/emitter";
import { hintReduce, hintStart, hintText, hintsPending } from "./hint-sequence";
import type { ComposeHintEvent } from "./hint-sequence";

export interface ComposeHints {
  feed(event: ComposeHintEvent): void;
  /** The hint for the status line, or null. */
  hint(): string | null;
  /** True while any hint is still to be taught in this session, so the status line keeps room. */
  pending(): boolean;
  /** What a screen reader hears when a hint starts to show; a new id each time. */
  announcement(): LiveAnnouncement;
}

/**
 * `store` is absent in tests that do not teach: then every hint is done. `target` names the
 * control the operator holds ("the space bar", "the key"), read each time a hint is made.
 */
export function createComposeHints(
  store: Pick<HintStore, "get" | "markDone"> | undefined,
  target?: () => string,
): ComposeHints {
  let state = hintStart(store?.get() ?? ALL_DONE);
  const announcer = createAnnouncer();

  return {
    feed(event) {
      if (!hintsPending(state.record)) return;
      const step = hintReduce(state, event, target?.());
      state = step.state;
      if (step.done.length > 0) store?.markDone(...step.done);
      if (step.announce !== null) announcer.announce(step.announce);
    },
    hint: () => (state.shown === null ? null : hintText(state.shown, target?.())),
    pending: () => hintsPending(state.record),
    announcement: announcer.current,
  };
}
