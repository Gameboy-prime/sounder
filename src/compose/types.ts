/**
 * Compose layer types.
 *
 * The composer is a pure reducer over the engine's own outputs. No React, no clock:
 * every timestamp it uses arrives on the input.
 */

import type { CommandCode, Element, KeyerOutput } from "../engine";

/**
 * One mark on the paper tape.
 *
 * - `element`: a dot or a dash, inked when the press ends. `position` is the 1-based
 *   place of the element in its sequence, so a view can start a new group at 1.
 * - `letter`: the decoded character, printed beneath the elements of its group.
 * - `rejected`: a sequence that matched nothing, shown struck through.
 * - `command`: a command keyed as Morse (not one chosen from the menu), named under its marks.
 * - `space`: a word space was added to the message, so the tape leaves a wider gap here.
 */
export type TapeEntry =
  | {
      readonly kind: "element";
      readonly element: Element;
      readonly position: number;
      readonly timestamp: number;
    }
  | { readonly kind: "letter"; readonly letter: string; readonly timestamp: number }
  | { readonly kind: "command"; readonly command: CommandCode; readonly timestamp: number }
  | { readonly kind: "space"; readonly timestamp: number }
  | {
      readonly kind: "rejected";
      readonly sequence: readonly Element[];
      readonly timestamp: number;
    };

/** A spoken message in the conversation log. */
export interface LogEntry {
  readonly text: string;
  /** Monotonic clock time, for ordering. Not a time of day. */
  readonly timestamp: number;
  /** Wall-clock time in epoch milliseconds, for display only. Supplied by the caller. */
  readonly spokenAt: number;
}

export interface ComposerState {
  /** The message being composed. Always in sentence case. */
  readonly message: string;
  /** Spoken messages, oldest first. */
  readonly log: readonly LogEntry[];
  /** Everything keyed so far, oldest first. The view shows only the recent part. */
  readonly tape: readonly TapeEntry[];
}

/** A command chosen from the action menu rather than keyed. */
type MenuCommand = {
  readonly type: "menu-command";
  readonly command: CommandCode | "clear-confirmed";
  readonly timestamp: number;
};

export type ComposerInput = KeyerOutput | MenuCommand | AcceptSuggestion | LogPhrase;

/**
 * A Phrase spoken from the Phrases screen: appended to the log with the trimmed text. The
 * Message and the tape are unchanged. Empty text after trimming changes nothing.
 */
type LogPhrase = {
  readonly type: "log-phrase";
  readonly text: string;
  readonly timestamp: number;
};

/** Accepting a suggestion: replaces the current token (or the finished word) with `text` and one space. */
type AcceptSuggestion = {
  readonly type: "accept-suggestion";
  readonly text: string;
  readonly timestamp: number;
  /** Absent: replace the current token. "finished-word": replace the finished word and its trailing space. */
  readonly replaces?: "finished-word";
};

export type ComposerEvent =
  | { readonly type: "spoken"; readonly text: string }
  /** A Phrase was logged. Distinct from `spoken`, so nothing teaches the learned vocabulary from it. */
  | { readonly type: "phrase-spoken"; readonly text: string }
  | { readonly type: "nothing-to-say" }
  | { readonly type: "alarm-requested" };

export interface ComposerResult {
  readonly state: ComposerState;
  readonly events: readonly ComposerEvent[];
}
