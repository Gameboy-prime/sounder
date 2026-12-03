/**
 * Token helpers for suggestions and shorthand.
 *
 * Pure string functions. No React, no DOM, no clock. Imports nothing outside
 * src/compose/suggest.
 */

/** A letter A to Z (either case) or an apostrophe. */
export const WORD_CHARACTER = /^[A-Za-z']$/;

/** One or more Word_Characters. */
export const WORD_TOKEN = /^[A-Za-z']+$/;

/** Word_Character runs joined by single spaces. */
const WORD_PHRASE = /^[A-Za-z']+(?: [A-Za-z']+)*$/;

/** Characters after the last space; "" when the message is empty or ends with a space. */
export function currentToken(message: string): string {
  return message.slice(message.lastIndexOf(" ") + 1);
}

/** The last run of non-space characters before the trailing space, as typed, or null. */
export function previousRaw(message: string): string | null {
  if (!message.endsWith(" ")) return null;
  const trimmed = message.trimEnd();
  if (trimmed === "") return null;
  return trimmed.slice(trimmed.lastIndexOf(" ") + 1);
}

/**
 * The Finished_Word: in Next_Word_Mode, the Previous_Word as typed when it consists of
 * Word_Characters only ("Wtr " gives "Wtr"; "wtr, " and "Done. " give null). Null when the
 * message does not end with a space.
 */
export function finishedWord(message: string): string | null {
  const raw = previousRaw(message);
  return raw !== null && WORD_TOKEN.test(raw) ? raw : null;
}

/** Last run of non-space characters before the trailing space, lower-cased; null unless the message ends with a space. */
export function previousWord(message: string): string | null {
  const raw = previousRaw(message);
  return raw === null ? null : raw.toLowerCase();
}

export type SuggestMode = "empty" | "completion" | "next-word";

export function suggestMode(message: string): SuggestMode {
  if (message.trim() === "") return "empty";
  return message.endsWith(" ") ? "next-word" : "completion";
}

/** Lower-cases and strips leading and trailing characters that are not Word_Characters. */
export function normaliseWord(raw: string): string {
  return raw.toLowerCase().replace(/^[^a-z']+|[^a-z']+$/g, "");
}

/** True when `text` contains at least one letter A to Z. */
export function hasLetter(text: string): boolean {
  return /[A-Za-z]/.test(text);
}

/** True when `raw` ends a sentence: a final ".", "?" or "!", optionally followed by closing quotes or brackets. */
export function endsSentence(raw: string): boolean {
  return /[.?!]["'\u201D\u2019)\]]*$/.test(raw);
}

/** Shorthand format (Requirement 4.8): key of one or more Word_Characters, expansion of Word_Character runs joined by single spaces. */
export type ShorthandFormatError =
  "empty-key" | "key-not-word-characters" | "empty-expansion" | "expansion-not-words";

export function checkShorthandEntry(key: string, expansion: string): ShorthandFormatError | null {
  if (key === "") return "empty-key";
  if (!WORD_TOKEN.test(key)) return "key-not-word-characters";
  if (expansion === "") return "empty-expansion";
  if (!WORD_PHRASE.test(expansion)) return "expansion-not-words";
  return null;
}
