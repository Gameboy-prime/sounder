/**
 * Phrase_Ops and the stored-value parser for the quick phrases.
 *
 * Pure functions: no React, no DOM, no storage, no clock, no randomness (Requirement 11.1).
 * Positions are 0-based. Every function that does not change the list returns the same array
 * object it was given, so callers can compare by identity. No input array is ever changed.
 *
 * Lengths are counted in UTF-16 code units (`String.prototype.length`), the same measure the
 * screen uses, so the limit and the screen can never disagree.
 */

import { DEFAULT_PHRASES } from "../data";

/** The longest Phrase, in characters after normalising. */
export const PHRASE_MAX_LENGTH = 120;
/** The most Phrases a list may hold. */
export const PHRASE_LIST_MAX = 30;
/** The localStorage key of the Phrases_Store. */
export const PHRASES_KEY = "sounder:v1:phrases";
/** The persisted shape's version. */
export const PHRASES_VERSION = 1;

export type PhraseList = readonly string[];
export type AddRejection = "empty" | "duplicate" | "too-long" | "full";
export type AddResult =
  | { readonly ok: true; readonly list: PhraseList; readonly index: number }
  | { readonly ok: false; readonly list: PhraseList; readonly reason: AddRejection };

/** The persisted shape. */
export interface PhrasesData {
  readonly phrases: readonly string[];
}

/** Trim, then collapse each run of whitespace to one space. */
export function normalisePhrase(text: string): string {
  return text.trim().replace(/\s+/g, " ");
}

/** normalisePhrase, then lower case. Two texts with the same key are duplicates. */
export function phraseKey(text: string): string {
  return normalisePhrase(text).toLowerCase();
}

/** The first reason that applies, in the order empty, duplicate, too-long, full; or null. */
export function addRejection(list: PhraseList, text: string): AddRejection | null {
  const normalised = normalisePhrase(text);
  if (normalised === "") return "empty";
  const key = normalised.toLowerCase();
  if (list.some((phrase) => phraseKey(phrase) === key)) return "duplicate";
  if (normalised.length > PHRASE_MAX_LENGTH) return "too-long";
  if (list.length >= PHRASE_LIST_MAX) return "full";
  return null;
}

/** Appends the normalised text, or returns the same list with the first reason it cannot. */
export function addPhrase(list: PhraseList, text: string): AddResult {
  const reason = addRejection(list, text);
  if (reason !== null) return { ok: false, list, reason };
  return { ok: true, list: [...list, normalisePhrase(text)], index: list.length };
}

function isPosition(list: PhraseList, index: number): boolean {
  return Number.isInteger(index) && index >= 0 && index < list.length;
}

/** Swaps position i with i - 1 (0-based). i <= 0 or out of range: the same list. */
export function movePhraseUp(list: PhraseList, index: number): PhraseList {
  if (!isPosition(list, index) || index === 0) return list;
  const next = [...list];
  const above = next[index - 1] as string;
  next[index - 1] = next[index] as string;
  next[index] = above;
  return next;
}

/** Removes position i. Out of range: the same list. */
export function deletePhrase(list: PhraseList, index: number): PhraseList {
  if (!isPosition(list, index)) return list;
  return [...list.slice(0, index), ...list.slice(index + 1)];
}

/** A fresh copy of the Default_Phrases. */
export function restoreDefaultPhrases(): PhraseList {
  return [...DEFAULT_PHRASES];
}

/** The persisted shape of a list. */
export function serialisePhrases(list: PhraseList): PhrasesData {
  return { phrases: [...list] };
}

/**
 * Total: any value gives a valid PhraseList, and it never throws.
 *
 * A value that is not an object, or whose `phrases` is not an array, gives the Default_Phrases
 * (Requirement 12.6). Otherwise each entry is kept, normalised and in order, when it is a string,
 * non-empty and at most 120 characters after normalising, and its Phrase_Key is new; then the
 * first 30 are kept (Requirement 12.5). An empty array gives an empty list (Requirement 12.4).
 */
export function parsePhrases(value: unknown): PhraseList {
  if (typeof value !== "object" || value === null) return restoreDefaultPhrases();
  let entries: unknown;
  try {
    entries = (value as { phrases?: unknown }).phrases;
  } catch {
    // A getter that throws (cannot come from JSON, but the parser stays total).
    return restoreDefaultPhrases();
  }
  if (!Array.isArray(entries)) return restoreDefaultPhrases();
  const kept: string[] = [];
  const seen = new Set<string>();
  for (const entry of entries as readonly unknown[]) {
    if (kept.length >= PHRASE_LIST_MAX) break;
    if (typeof entry !== "string") continue;
    const normalised = normalisePhrase(entry);
    if (normalised === "" || normalised.length > PHRASE_MAX_LENGTH) continue;
    const key = normalised.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    kept.push(normalised);
  }
  return kept;
}

/**
 * Runs the migration steps from `version` to PHRASES_VERSION, then parsePhrases.
 * Version 1 is the first shape, so any older version goes straight to the parser. A later shape
 * change adds its step here, before parsing. The store never calls this with a newer version.
 */
export function migratePhrases(persisted: unknown, _version: number): PhraseList {
  return parsePhrases(persisted);
}
