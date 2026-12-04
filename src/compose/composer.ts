/**
 * Composer reducer.
 *
 * Applies keyer outputs (and menu commands) to the message, the conversation log and
 * the tape. Pure: no React, no clock, no randomness. Imports only from src/engine.
 *
 * Invariants after every step:
 *   - message equals sentenceCase(message): sentence starts and every pronoun I (I, I'm,
 *     I'll, I've, I'd) are capitals, every other letter is lower case
 *   - message never starts with a space and never contains two spaces in a row
 */

import type { ComposerInput, ComposerResult, ComposerState, TapeEntry } from "./types";
import { currentToken, finishedWord } from "./suggest/tokens";

const NO_EVENTS: ComposerResult["events"] = [];

export function initialComposerState(): ComposerState {
  return { message: "", log: [], tape: [] };
}

/** What may follow a pronoun I "i" up to the next word boundary: I, I', I'm, I'l, I'll, I'v, I've, I'd. */
const PRONOUN_I_TAILS: ReadonlySet<string> = new Set([
  "",
  "'",
  "'m",
  "'l",
  "'ll",
  "'v",
  "'ve",
  "'d",
]);

const LETTER_OR_DIGIT = /^[\p{L}\p{N}]$/u;

/** Characters that do not end a word: letters, digits and the apostrophe. */
function isWordCharacter(ch: string): boolean {
  return ch === "'" || LETTER_OR_DIGIT.test(ch);
}

/**
 * True when `chars[index]` (already lower case) is a pronoun I: an "i" at the start of the
 * message or after a character that is not a letter or digit, followed up to the next
 * word boundary by one of PRONOUN_I_TAILS. Never looks past the end of the current word.
 */
function isPronounI(chars: readonly string[], index: number): boolean {
  if (chars[index] !== "i") return false;
  const before = chars[index - 1];
  if (before !== undefined && LETTER_OR_DIGIT.test(before)) return false;
  let tail = "";
  for (let j = index + 1; j < chars.length; j++) {
    const ch = chars[j] as string;
    if (!isWordCharacter(ch)) break;
    tail += ch;
    // The longest tail is three characters; anything longer cannot match.
    if (tail.length > 3) return false;
  }
  return PRONOUN_I_TAILS.has(tail);
}

/**
 * Morse has no case, so the composer applies sentence case to the lower-case message:
 *   1. the first letter of the message and the first letter after ". ", "? " or "! " are
 *      capitals (this rule looks only at the characters before the letter);
 *   2. every pronoun I ("i", "i'm", "i'll", "i've", "i'd" and the incomplete "i'", "i'l",
 *      "i'v" as whole words) is "I" (this rule looks ahead, but never past the next
 *      word boundary, so a trailing lone "i" is "I" until a letter or digit follows it);
 *   3. every other letter is lower case.
 * The output depends only on `message.toLowerCase()`, so the function is idempotent.
 */
export function sentenceCase(message: string): string {
  const chars = Array.from(message.toLowerCase());
  let out = "";
  let capitalise = true;
  let previous = "";
  for (let index = 0; index < chars.length; index++) {
    const ch = chars[index] as string;
    if (ch === " ") {
      if (previous === "." || previous === "?" || previous === "!") capitalise = true;
      out += ch;
    } else if (ch.toLowerCase() !== ch.toUpperCase()) {
      out += capitalise || isPronounI(chars, index) ? ch.toUpperCase() : ch;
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
 * Replaces the current token (the text after the last space) with `text` plus one space,
 * then applies sentence case. Text before the token is unchanged, because the message is
 * already in sentence case, the kept head is empty or ends with a space (a word boundary),
 * and `sentenceCase` never looks past the end of the current word. Empty or whitespace-only text leaves the message unchanged.
 *
 * With `replaces: "finished-word"` and a finished word (the message ends in a word of
 * word characters and one space), that word and its trailing space are cut instead, so
 * "Wtr " with "water" gives "Water " with exactly one space. Without a finished word the
 * current token rule applies, so the function stays total.
 */
export function acceptText(message: string, text: string, replaces?: "finished-word"): string {
  const clean = text.trim().replace(/\s+/g, " ");
  if (clean === "") return message;
  const finished = replaces === "finished-word" ? finishedWord(message) : null;
  // The finished word plus its one trailing space, or the current token.
  const cut = finished === null ? currentToken(message).length : finished.length + 1;
  const head = message.slice(0, message.length - cut);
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
export function composerReduce(
  state: ComposerState,
  input: ComposerInput,
  spokenAt?: number,
): ComposerResult {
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
    case "space": {
      const next = appendSpace(state);
      // Only a space that was added shows on the tape; one refused (at the start, or twice in
      // a row) leaves no gap.
      return {
        state:
          next === state ? state : withTape(next, { kind: "space", timestamp: input.timestamp }),
        events: NO_EVENTS,
      };
    }
    case "command": {
      // Only a keyed command has marks on the tape; one chosen from the menu was not keyed.
      const result = applyCommand(state, input.value, input.timestamp, at(input.timestamp));
      const entry: TapeEntry = {
        kind: "command",
        command: input.value,
        timestamp: input.timestamp,
      };
      return { ...result, state: withTape(result.state, entry) };
    }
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
      return {
        state: withMessage(state, acceptText(state.message, input.text, input.replaces)),
        events: NO_EVENTS,
      };
    case "log-phrase":
      return logPhrase(state, input.text, input.timestamp, at(input.timestamp));
  }
}

/** Appends a spoken Phrase to the log. The Message and the tape stay as they are. */
function logPhrase(
  state: ComposerState,
  raw: string,
  timestamp: number,
  spokenAt: number,
): ComposerResult {
  const text = raw.trim();
  if (text === "") return { state, events: NO_EVENTS };
  return {
    state: { ...state, log: [...state.log, { text, timestamp, spokenAt }] },
    events: [{ type: "phrase-spoken", text }],
  };
}
