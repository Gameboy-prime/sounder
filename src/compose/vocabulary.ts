/**
 * Vocabulary: what the operator has spoken (words and word pairs) and their own shorthand.
 *
 * Pure reducers, a canonical serialiser and a sanitiser that never throws. No clock: "oldest"
 * means the least recently learned, measured by a learning counter (`tick`).
 *
 * The rules live here, beside the word rules in ./suggest they share, so cleaning and format
 * rules have one definition. The persisted store in src/state receives them through
 * `createVocabularyRules`, so the state layer never imports this one.
 */

import { extractLearning } from "./suggest/learn";
import { checkShorthandEntry, hasLetter, normaliseWord } from "./suggest/tokens";
import type { ShorthandFormatError } from "./suggest/tokens";

const MAX_LEARNED_WORDS = 5_000;
const MAX_WORD_PAIRS = 20_000;

export interface VocabularyLimits {
  readonly maxWords: number;
  readonly maxPairs: number;
}

const DEFAULT_LIMITS: VocabularyLimits = {
  maxWords: MAX_LEARNED_WORDS,
  maxPairs: MAX_WORD_PAIRS,
};

interface CountEntry {
  readonly count: number;
  readonly tick: number;
}

export interface VocabularyState {
  readonly words: ReadonlyMap<string, CountEntry>;
  readonly pairs: ReadonlyMap<string, ReadonlyMap<string, CountEntry>>;
  readonly shorthand: ReadonlyMap<string, string>;
  /** Learning counter. Increments once per learn call; stands in for "time" in eviction. */
  readonly tick: number;
}

/** The persisted shape: canonical, sorted tuple arrays (no object keys, so no prototype clashes). */
export interface VocabularyData {
  readonly words: readonly (readonly [word: string, count: number, tick: number])[];
  readonly pairs: readonly (readonly [
    first: string,
    second: string,
    count: number,
    tick: number,
  ])[];
  readonly shorthand: readonly (readonly [key: string, expansion: string])[];
  readonly tick: number;
}

/** What the suggestions read: counts only, without the learning counter. */
export interface VocabularyCounts {
  readonly learned: ReadonlyMap<string, number>;
  readonly pairs: ReadonlyMap<string, ReadonlyMap<string, number>>;
  readonly operatorShorthand: readonly (readonly [string, string])[];
}

export const EMPTY_VOCABULARY: VocabularyState = {
  words: new Map(),
  pairs: new Map(),
  shorthand: new Map(),
  tick: 0,
};

const byCode = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** (count, tick, key) ascending: the first entries are evicted first. */
function evictionOrder(
  a: { count: number; tick: number; key: string },
  b: { count: number; tick: number; key: string },
) {
  return a.count - b.count || a.tick - b.tick || byCode(a.key, b.key);
}

const PAIR_SEPARATOR = " ";

function enforceLimits(state: VocabularyState, limits: VocabularyLimits): VocabularyState {
  let { words, pairs } = state;

  if (words.size > limits.maxWords) {
    const entries = [...words].map(([key, entry]) => ({ key, ...entry }));
    entries.sort(evictionOrder);
    const drop = new Set(
      entries.slice(0, words.size - Math.max(0, limits.maxWords)).map((entry) => entry.key),
    );
    words = new Map([...words].filter(([key]) => !drop.has(key)));
  }

  let pairCount = 0;
  for (const inner of pairs.values()) pairCount += inner.size;
  if (pairCount > limits.maxPairs) {
    const entries: { key: string; first: string; second: string; count: number; tick: number }[] =
      [];
    for (const [first, inner] of pairs) {
      for (const [second, entry] of inner) {
        entries.push({ key: first + PAIR_SEPARATOR + second, first, second, ...entry });
      }
    }
    entries.sort(evictionOrder);
    const kept = entries.slice(pairCount - Math.max(0, limits.maxPairs));
    const next = new Map<string, Map<string, CountEntry>>();
    for (const entry of kept) {
      const inner = next.get(entry.first) ?? new Map<string, CountEntry>();
      inner.set(entry.second, { count: entry.count, tick: entry.tick });
      next.set(entry.first, inner);
    }
    pairs = next;
  }

  return words === state.words && pairs === state.pairs ? state : { ...state, words, pairs };
}

/** Learns the words and in-sentence pairs of a spoken message. Text with no word leaves the state unchanged. */
export function learnFromText(
  state: VocabularyState,
  spokenText: string,
  limits: VocabularyLimits = DEFAULT_LIMITS,
): VocabularyState {
  const learning = extractLearning(spokenText);
  if (learning.words.length === 0) return state;
  const tick = state.tick + 1;
  const words = new Map(state.words);
  for (const word of learning.words) {
    words.set(word, { count: (words.get(word)?.count ?? 0) + 1, tick });
  }
  const pairs = new Map<string, ReadonlyMap<string, CountEntry>>(state.pairs);
  for (const [first, second] of learning.pairs) {
    const inner = new Map(pairs.get(first) ?? []);
    inner.set(second, { count: (inner.get(second)?.count ?? 0) + 1, tick });
    pairs.set(first, inner);
  }
  return enforceLimits({ ...state, words, pairs, tick }, limits);
}

/** Forgets every learned word and pair. Keeps the operator's shorthand. */
export function clearLearned(state: VocabularyState): VocabularyState {
  return { ...state, words: new Map(), pairs: new Map() };
}

export function addShorthandEntry(
  state: VocabularyState,
  key: string,
  expansion: string,
): { ok: true; state: VocabularyState } | { ok: false; error: ShorthandFormatError } {
  const error = checkShorthandEntry(key, expansion);
  if (error) return { ok: false, error };
  const shorthand = new Map(state.shorthand);
  shorthand.set(key.toLowerCase(), expansion);
  return { ok: true, state: { ...state, shorthand } };
}

function removeShorthandEntry(state: VocabularyState, key: string): VocabularyState {
  const lower = key.toLowerCase();
  if (!state.shorthand.has(lower)) return state;
  const shorthand = new Map(state.shorthand);
  shorthand.delete(lower);
  return { ...state, shorthand };
}

/** Canonical form: equal states give identical JSON. */
export function serialiseVocabulary(state: VocabularyState): VocabularyData {
  const words = [...state.words]
    .sort(([a], [b]) => byCode(a, b))
    .map(([word, entry]) => [word, entry.count, entry.tick] as const);
  const pairs: (readonly [string, string, number, number])[] = [];
  for (const [first, inner] of [...state.pairs].sort(([a], [b]) => byCode(a, b))) {
    for (const [second, entry] of [...inner].sort(([a], [b]) => byCode(a, b))) {
      pairs.push([first, second, entry.count, entry.tick]);
    }
  }
  const shorthand = [...state.shorthand]
    .sort(([a], [b]) => byCode(a, b))
    .map(([key, expansion]) => [key, expansion] as const);
  return { words, pairs, shorthand, tick: state.tick };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function list(value: unknown): readonly unknown[] {
  return Array.isArray(value) ? value : [];
}

const isCount = (n: unknown): n is number =>
  typeof n === "number" && Number.isSafeInteger(n) && n > 0;
const isTick = (n: unknown): n is number =>
  typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
const isWord = (word: unknown): word is string =>
  typeof word === "string" && normaliseWord(word) === word && hasLetter(word);

/** Keeps the higher count, then the higher tick. */
function better(existing: CountEntry | undefined, candidate: CountEntry): boolean {
  if (!existing) return true;
  return (
    candidate.count > existing.count ||
    (candidate.count === existing.count && candidate.tick > existing.tick)
  );
}

/** Returns a valid state from any value. Malformed entries are dropped one by one. Never throws. */
export function sanitiseVocabulary(
  value: unknown,
  limits: VocabularyLimits = DEFAULT_LIMITS,
): VocabularyState {
  try {
    const input = isRecord(value) ? value : {};
    let tick = isTick(input["tick"]) ? input["tick"] : 0;

    const words = new Map<string, CountEntry>();
    for (const tuple of list(input["words"])) {
      if (!Array.isArray(tuple) || tuple.length !== 3) continue;
      const [word, count, wordTick] = tuple as unknown[];
      if (!isWord(word) || !isCount(count) || !isTick(wordTick)) continue;
      const entry = { count, tick: wordTick };
      if (better(words.get(word), entry)) words.set(word, entry);
      tick = Math.max(tick, wordTick);
    }

    const pairs = new Map<string, Map<string, CountEntry>>();
    for (const tuple of list(input["pairs"])) {
      if (!Array.isArray(tuple) || tuple.length !== 4) continue;
      const [first, second, count, pairTick] = tuple as unknown[];
      if (!isWord(first) || !isWord(second) || !isCount(count) || !isTick(pairTick)) continue;
      const inner = pairs.get(first) ?? new Map<string, CountEntry>();
      const entry = { count, tick: pairTick };
      if (better(inner.get(second), entry)) inner.set(second, entry);
      pairs.set(first, inner);
      tick = Math.max(tick, pairTick);
    }

    const shorthand = new Map<string, string>();
    for (const tuple of list(input["shorthand"])) {
      if (!Array.isArray(tuple) || tuple.length !== 2) continue;
      const [key, expansion] = tuple as unknown[];
      if (typeof key !== "string" || typeof expansion !== "string") continue;
      if (checkShorthandEntry(key, expansion) !== null) continue;
      shorthand.set(key.toLowerCase(), expansion);
    }

    return enforceLimits({ words, pairs, shorthand, tick }, limits);
  } catch {
    // Stored data from any source is untrusted; anything that defeats the checks above
    // starts the operator from an empty vocabulary rather than breaking suggestions.
    return EMPTY_VOCABULARY;
  }
}

/** The counts the suggestions read, built from the state. */
export function vocabularyCounts(state: VocabularyState): VocabularyCounts {
  const learned = new Map<string, number>();
  for (const [word, entry] of state.words) learned.set(word, entry.count);
  const pairs = new Map<string, Map<string, number>>();
  for (const [first, inner] of state.pairs) {
    pairs.set(first, new Map([...inner].map(([second, entry]) => [second, entry.count])));
  }
  const operatorShorthand = serialiseVocabulary({
    ...EMPTY_VOCABULARY,
    shorthand: state.shorthand,
  }).shorthand;
  return { learned, pairs, operatorShorthand };
}

/** The rules the persisted vocabulary store follows, within `limits`. */
export function createVocabularyRules(limits: VocabularyLimits = DEFAULT_LIMITS) {
  return {
    empty: EMPTY_VOCABULARY,
    sanitise: (value: unknown) => sanitiseVocabulary(value, limits),
    serialise: serialiseVocabulary,
    learn: (state: VocabularyState, spokenText: string) => learnFromText(state, spokenText, limits),
    clearLearned,
    hasLearned: (state: VocabularyState) => state.words.size > 0 || state.pairs.size > 0,
    addShorthand: addShorthandEntry,
    removeShorthand: removeShorthandEntry,
    counts: vocabularyCounts,
  };
}
