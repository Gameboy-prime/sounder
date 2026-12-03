/**
 * Suggest_Engine: up to three suggestions for the message being composed.
 *
 * - Completion_Mode (the message ends in a token): expansions first, in Expander order,
 *   then completions of the token ranked by `compareCandidates`.
 * - Next_Word_Mode (the message ends in a space): second words of the operator's own word
 *   pairs. With no history, nothing.
 * - Empty message: nothing.
 *
 * Pure: the same input always gives the same list. No React, no DOM, no clock, no randomness.
 * Data (word list, blocklist, shorthand) arrives as arguments.
 */

import type { Expander } from "./expander";
import { ABSENT_RANK, compareCandidates } from "./rank";
import type { Candidate } from "./rank";
import { WORD_TOKEN, currentToken, endsSentence, normaliseWord, previousRaw, suggestMode } from "./tokens";
import type { WordIndex } from "./word-index";

export type SuggestionKind = "completion" | "next-word" | "expansion";

export interface Suggestion {
  readonly kind: SuggestionKind;
  /** Text to insert. Lower case for completions and next words. */
  readonly text: string;
  /** For expansions: the token that was expanded ("wtr"). */
  readonly trigger?: string;
  /** For expansions: the Expander id. */
  readonly source?: string;
}

export const MAX_SUGGESTIONS = 3;

export interface SuggestInput {
  readonly message: string;
  /** null while loading or after a failure. */
  readonly index: WordIndex | null;
  /** Learned_Vocabulary: word to spoken count. */
  readonly learned: ReadonlyMap<string, number>;
  /** Word_Pairs: first word to (second word to count). */
  readonly pairs: ReadonlyMap<string, ReadonlyMap<string, number>>;
  readonly expanders: readonly Expander[];
  readonly blocklist: ReadonlySet<string>;
}

const NONE: readonly Suggestion[] = [];
const LOWER_WORD = /^[a-z']+$/;

/** True when every word of `text` (split on spaces, normalised) is absent from the blocklist. */
export function isAllowed(text: string, blocklist: ReadonlySet<string>): boolean {
  if (blocklist.size === 0) return true;
  return text.split(" ").every((word) => !blocklist.has(normaliseWord(word)));
}

/** Drops disallowed and repeated (case-insensitive) texts, keeping the first, and takes three. */
function finalise(list: readonly Suggestion[], blocklist: ReadonlySet<string>): readonly Suggestion[] {
  const seen = new Set<string>();
  const out: Suggestion[] = [];
  for (const suggestion of list) {
    if (!isAllowed(suggestion.text, blocklist)) continue;
    const key = suggestion.text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(suggestion);
    if (out.length >= MAX_SUGGESTIONS) break;
  }
  return out;
}

function rankOf(index: WordIndex | null, word: string): number {
  return index?.rankOf(word) ?? ABSENT_RANK;
}

/**
 * Learned words in code-unit order, built once per Learned_Vocabulary map. The maps are
 * read-only snapshots (the store builds new ones on every change), so caching by identity
 * never changes a result; it only spares the 5,000-word scan on every letter.
 */
const sortedLearnedCache = new WeakMap<ReadonlyMap<string, number>, readonly string[]>();

function sortedLearned(learned: ReadonlyMap<string, number>): readonly string[] {
  let sorted = sortedLearnedCache.get(learned);
  if (!sorted) {
    sorted = [...learned.keys()].filter((w) => LOWER_WORD.test(w)).sort();
    sortedLearnedCache.set(learned, sorted);
  }
  return sorted;
}

/** First position in `sorted` whose word is not below `prefix`. */
function lowerBound(sorted: readonly string[], prefix: string): number {
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if ((sorted[mid] as string) < prefix) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

function completions(input: SuggestInput, token: string, expansionCount: number): Suggestion[] {
  const t = token.toLowerCase();
  const { index, learned, blocklist } = input;

  // Words starting with t form one contiguous run in code-unit order.
  const learnedMatches: Candidate[] = [];
  const sorted = sortedLearned(learned);
  for (let i = lowerBound(sorted, t); i < sorted.length; i++) {
    const word = sorted[i] as string;
    if (!word.startsWith(t)) break;
    const count = learned.get(word) ?? 0;
    if (count > 0 && word.length > t.length) {
      learnedMatches.push({ text: word, rank: rankOf(index, word), count });
    }
  }

  // Unlearned list words compete on rank alone, so the first `needed` allowed ones that are
  // not learned are the only ones that can reach the final three.
  const listMatches: Candidate[] = [];
  if (index) {
    const needed = MAX_SUGGESTIONS + expansionCount;
    let limit = needed + learnedMatches.length + 1;
    for (;;) {
      const found = index.lookup(t, limit);
      listMatches.length = 0;
      for (const word of found) {
        if (word.length <= t.length || (learned.get(word) ?? 0) > 0) continue;
        if (!isAllowed(word, blocklist)) continue;
        listMatches.push({ text: word, rank: rankOf(index, word), count: 0 });
        if (listMatches.length >= needed) break;
      }
      if (listMatches.length >= needed || found.length < limit) break;
      limit *= 2;
    }
  }

  return [...learnedMatches, ...listMatches]
    .sort(compareCandidates)
    .map((candidate): Suggestion => ({ kind: "completion", text: candidate.text }));
}

function nextWords(input: SuggestInput): readonly Suggestion[] {
  const raw = previousRaw(input.message);
  if (raw === null || endsSentence(raw)) return NONE;
  const seconds = input.pairs.get(normaliseWord(raw));
  if (!seconds || seconds.size === 0) return NONE;
  const candidates = [...seconds]
    .filter(([word, count]) => count > 0 && word !== "")
    .map(([word, count]) => ({ word, count, rank: rankOf(input.index, word) }))
    .sort((a, b) => b.count - a.count || a.rank - b.rank || (a.word < b.word ? -1 : a.word > b.word ? 1 : 0));
  return finalise(
    candidates.map((c): Suggestion => ({ kind: "next-word", text: c.word })),
    input.blocklist,
  );
}

export function computeSuggestions(input: SuggestInput): readonly Suggestion[] {
  const mode = suggestMode(input.message);
  if (mode === "empty") return NONE;
  if (mode === "next-word") return nextWords(input);

  const token = currentToken(input.message);
  const expansions: Suggestion[] = [];
  for (const expander of input.expanders) {
    for (const candidate of expander.expand({ message: input.message, token })) {
      if (candidate.text.trim() === "") continue;
      expansions.push({ kind: "expansion", text: candidate.text, trigger: token, source: expander.id });
    }
  }
  const words = WORD_TOKEN.test(token) ? completions(input, token, expansions.length) : [];
  return finalise([...expansions, ...words], input.blocklist);
}
