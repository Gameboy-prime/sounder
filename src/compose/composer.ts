/**
 * Composer reducer.
 *
 * Applies keyer outputs (and menu commands) to the message, the conversation log and
 * the tape. Pure: no React, no clock, no randomness. Imports only from src/engine.
 *
 * Invariants after every step:
 *   - message equals sentenceCase(message)
 *   - message never starts with a space and never contains two spaces in a row
 */

import type {
  ComposerInput,
  ComposerResult,
  ComposerState,
  TapeEntry,
} from "./types";
import { currentToken } from "./suggest/tokens";

const NO_EVENTS: ComposerResult["events"] = [];

export function initialComposerState(): ComposerState {
  return { message: "", log: [], tape: [] };
}

/**
 * Morse has no case, so the composer applies sentence case: the first letter of the
 * message and the first letter after ". ", "? " or "! " are capitals; every other
 * letter is lower case.
 */
export function sentenceCase(message: string): string {
  let out = "";
  let capitalise = true;
  let previous = "";
  for (const ch of message) {
    if (ch === " ") {
      if (previous === "." || previous === "?" || previous === "!") capitalise = true;
      out += ch;
    } else if (ch.toLowerCase() !== ch.toUpperCase()) {
      out += capitalise ? ch.toUpperCase() : ch.toLowerCase();
      capitalise = false;
    } else {
      out += ch;
    }
    previous = ch;
  }
  return out;
}

function withMessage(state: ComposerState, message: string): ComposerState {
  return { ...state, message: sentenceCase(message) };
}

/**
 * Replaces the Current_Token (the text after the last space) with `text` plus one space,
 * then applies sentence case. Text before the token is unchanged, because the message is
 * already in sentence case and `sentenceCase` decides each character only from what comes
 * before it. Empty or whitespace-only text leaves the message unchanged.
 */
export function acceptText(message: string, text: string): string {
  const clean = text.trim().replace(/\s+/g, " ");
  if (clean === "") return message;
  const head = message.slice(0, message.length - currentToken(message).length);
  return sentenceCase(head + clean + " ");
}

function appendSpace(state: ComposerState): ComposerState {
  if (state.message === "" || state.message.endsWith(" ")) return state;
  return withMessage(state, state.message + " ");
}

function appendCharacter(state: ComposerState, value: string): ComposerState {
  if (value === "") return state;
  // A space typed as a character follows the same rule as a space output.
  const text = value.replace(/ +/g, " ");
  let next = state;
  for (const ch of text) {
    next = ch === " " ? appendSpace(next) : withMessage(next, next.message + ch);
  }
  return next;
}

function deleteChar(state: ComposerState): ComposerState {
  return withMessage(state, Array.from(state.message).slice(0, -1).join(""));
}

/** Removes the last word and any spaces after it. */
function deleteWord(state: ComposerState): ComposerState {
  return withMessage(state, state.message.replace(/[^ ]+ *$/, ""));
}

function speak(state: ComposerState, timestamp: number, spokenAt: number): ComposerResult {
  const text = state.message.trim();
  if (text === "") return { state, events: [{ type: "nothing-to-say" }] };
  return {
    state: { ...state, message: "", log: [...state.log, { text, timestamp, spokenAt }] },
    events: [{ type: "spoken", text }],
  };
}

function withTape(state: ComposerState, entry: TapeEntry): ComposerState {
  return { ...state, tape: [...state.tape, entry] };
}

type CommandValue = Extract<ComposerInput, { type: "command" }>["value"];

function applyCommand(
  state: ComposerState,
  command: CommandValue,
  timestamp: number,
  spokenAt: number,
): ComposerResult {
  switch (command) {
    case "cmd:space":
      return { state: appendSpace(state), events: NO_EVENTS };
    case "cmd:delete-char":
      return { state: deleteChar(state), events: NO_EVENTS };
    case "cmd:delete-word":
      return { state: deleteWord(state), events: NO_EVENTS };
    case "cmd:speak":
      return speak(state, timestamp, spokenAt);
    case "cmd:alarm":
      return { state, events: [{ type: "alarm-requested" }] };
  }
}

/**
 * @param spokenAt Wall-clock time (epoch ms) stored on a log entry if this input speaks. The
 *   caller supplies it, so the composer reads no clock. It defaults to the input's own
 *   timestamp, which is only right in tests.
 */
export function composerReduce(state: ComposerState, input: ComposerInput, spokenAt?: number): ComposerResult {
  const at = (timestamp: number) => spokenAt ?? timestamp;
  switch (input.type) {
    case "element":
      return {
        state: withTape(state, {
          kind: "element",
          element: input.value,
          position: input.sequence.length,
          timestamp: input.timestamp,
        }),
        events: NO_EVENTS,
      };
    case "character":
      return {
        state: withTape(appendCharacter(state, input.value), {
          kind: "letter",
          letter: input.value.toUpperCase(),
          timestamp: input.timestamp,
        }),
        events: NO_EVENTS,
      };
    case "space":
      return { state: appendSpace(state), events: NO_EVENTS };
    case "command":
      return applyCommand(state, input.value, input.timestamp, at(input.timestamp));
    case "long-hold":
      return { state, events: NO_EVENTS };
    case "rejected":
      return {
        state: withTape(state, {
          kind: "rejected",
          sequence: input.sequence,
          timestamp: input.timestamp,
        }),
        events: NO_EVENTS,
      };
    case "menu-command":
      if (input.command === "clear-confirmed") {
        return { state: { ...state, message: "" }, events: NO_EVENTS };
      }
      return applyCommand(state, input.command, input.timestamp, at(input.timestamp));
    case "accept-suggestion":
      return { state: withMessage(state, acceptText(state.message, input.text)), events: NO_EVENTS };
  }
}
