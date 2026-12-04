/**
 * The first-session hints in Compose: which single hint, if any, the status line shows now.
 * A pure reducer over what the operator has done. It imports only the hint types from the
 * state folder, and nothing from React, the DOM or a clock.
 *
 * Each hint teaches the next step once:
 *   - letter       after the first letter: pause a little longer to end the word
 *   - word         after the first word: hold until Menu, then choose Speak
 *   - suggestions  when suggestions first appear: they are first in the menu
 *   - phrases      after the first spoken message: Phrases has ready-made sentences
 *
 * The rules, all pure:
 *   - A trigger makes a hint due. At most one hint shows at a time, the highest priority due
 *     (letter, then word, suggestions, phrases), and it stays until the operator does what it
 *     teaches. Nothing hides a hint on a timer.
 *   - A hint is announced once, when it first shows, and shows in one stretch only.
 *   - Doing the thing marks it done: ending a word ends the letter hint, opening the menu ends
 *     the letter and word hints, closing the menu ends the suggestions hint (which shows while
 *     the menu is open, where the suggestions are), opening Phrases or keying the next
 *     message's first letter ends the phrases hint.
 *   - The first spoken message ends the letter, word and suggestions hints whether or not they
 *     showed, and after it only the phrases hint can show: the set ends.
 */

import type { HintId, HintRecord } from "../../state";

export type ComposeHintEvent =
  | { readonly type: "letter-committed" }
  /** A word ended: the first space. */
  | { readonly type: "word-ended" }
  | { readonly type: "suggestions-shown" }
  | { readonly type: "menu-opened" }
  | { readonly type: "menu-closed" }
  | { readonly type: "phrases-opened" }
  | { readonly type: "message-spoken" };

export interface HintState {
  readonly record: HintRecord;
  /** Triggered and not yet done, in the order they became due. */
  readonly due: readonly HintId[];
  /** The hint shown now, or null. */
  readonly shown: HintId | null;
  /** Every hint that has shown, so none shows twice. */
  readonly announced: readonly HintId[];
}

export interface HintStep {
  readonly state: HintState;
  /** The text to announce once, because a hint has just started to show, or null. */
  readonly announce: string | null;
  /** The hints this event finished, for the store to keep. */
  readonly done: readonly HintId[];
}

const PRIORITY: readonly HintId[] = ["letter", "word", "suggestions", "phrases"];

/** What the operator presses, in a sentence: "the space bar", "the key", "your switch". */
const DEFAULT_TARGET = "the space bar";

function hintTexts(target: string): Readonly<Record<HintId, string>> {
  return {
    letter: "Pause a little longer to end the word, or keep keying",
    word: `Hold ${target} until the meter reaches Menu to open the menu, then choose Speak`,
    suggestions: "Suggestions are first in the menu",
    phrases: "Phrases in the menu has ready-made sentences",
  };
}

/** `target` names the control the operator holds; the hints name no other. */
export function hintText(id: HintId, target: string = DEFAULT_TARGET): string {
  return hintTexts(target)[id];
}

export function hintStart(record: HintRecord): HintState {
  return { record, due: [], shown: null, announced: [] };
}

/** True while at least one hint has still to be taught. */
export function hintsPending(record: HintRecord): boolean {
  return PRIORITY.some((id) => !record[id]);
}

export function hintReduce(
  state: HintState,
  event: ComposeHintEvent,
  target: string = DEFAULT_TARGET,
): HintStep {
  let record = state.record;
  let due = state.due;
  const done: HintId[] = [];

  const finish = (id: HintId): void => {
    due = due.filter((candidate) => candidate !== id);
    if (record[id]) return;
    record = { ...record, [id]: true };
    done.push(id);
  };
  const makeDue = (id: HintId): void => {
    if (!record[id] && !due.includes(id)) due = [...due, id];
  };

  switch (event.type) {
    case "letter-committed":
      // A first letter after a spoken message ends the phrases hint; otherwise it starts the letter hint.
      if (due.includes("phrases")) finish("phrases");
      else makeDue("letter");
      break;
    case "word-ended":
      finish("letter");
      makeDue("word");
      break;
    case "suggestions-shown":
      makeDue("suggestions");
      break;
    case "menu-opened":
      // The operator has found the menu: the letter and word hints have done their job.
      finish("letter");
      finish("word");
      break;
    case "menu-closed":
      // The suggestions hint is shown while the menu is open, where the suggestions are.
      finish("suggestions");
      break;
    case "phrases-opened":
      finish("phrases");
      break;
    case "message-spoken":
      finish("letter");
      finish("word");
      finish("suggestions");
      makeDue("phrases");
      break;
  }

  // The hint on show stays until it is done; only then does the next due hint take its place.
  const keep = state.shown !== null && !record[state.shown] ? state.shown : null;
  const next =
    keep ?? PRIORITY.find((id) => due.includes(id) && !state.announced.includes(id)) ?? null;
  const starts = next !== null && next !== state.shown;
  return {
    state: {
      record,
      due,
      shown: next,
      announced: starts && next !== null ? [...state.announced, next] : state.announced,
    },
    announce: starts && next !== null ? hintText(next, target) : null,
    done,
  };
}
