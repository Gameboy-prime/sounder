import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { createShorthandExpander, mergeShorthand } from "../compose/suggest/expander";
import { computeSuggestions } from "../compose/suggest/suggest";
import {
  TEST_BLOCKLIST_SET,
  messageArb,
  phraseArb,
  spokenTextArb,
  tokenArb,
  wordArb,
  wordListArb,
} from "../compose/suggest/test-helpers";
import {
  checkShorthandEntry,
  endsSentence,
  hasLetter,
  normaliseWord,
} from "../compose/suggest/tokens";
import { buildWordIndex } from "../compose/suggest/word-index";
import { memoryStorage } from "./test-helpers";
import {
  EMPTY_VOCABULARY,
  addShorthandEntry,
  clearLearned,
  learnFromText,
  sanitiseVocabulary,
  serialiseVocabulary,
} from "./vocabulary";
import type { VocabularyLimits, VocabularyState } from "./vocabulary";
import { createVocabularyStore } from "./vocabulary-store";
import type { VocabularyStore } from "./vocabulary-store";

const RUNS = { numRuns: 300 };
const HUGE: VocabularyLimits = { maxWords: 1_000_000, maxPairs: 1_000_000 };
const BUILT_IN: readonly (readonly [string, string])[] = [
  ["ty", "thank you"],
  ["wtr", "water"],
];

const shorthandEntriesArb = fc.array(fc.tuple(wordArb, phraseArb), { maxLength: 6 });

function stateFrom(
  texts: readonly string[],
  shorthand: readonly (readonly [string, string])[],
  limits?: VocabularyLimits,
): VocabularyState {
  let state = EMPTY_VOCABULARY;
  for (const text of texts) state = learnFromText(state, text, limits);
  for (const [k, v] of shorthand) {
    const result = addShorthandEntry(state, k, v);
    if (result.ok) state = result.state;
  }
  return state;
}

const stateArb = fc
  .tuple(fc.array(spokenTextArb, { maxLength: 6 }), shorthandEntriesArb)
  .map(([texts, shorthand]) => stateFrom(texts, shorthand));

/** Independent count of what a text should teach. */
function expectedLearning(text: string): {
  words: Map<string, number>;
  pairs: Map<string, number>;
} {
  const words = new Map<string, number>();
  const pairs = new Map<string, number>();
  let previous: string | null = null;
  for (const raw of text.split(/[ \t\n\r]+/).filter((t) => t !== "")) {
    const w = normaliseWord(raw);
    if (!/[a-z]/.test(w)) {
      previous = null;
      continue;
    }
    words.set(w, (words.get(w) ?? 0) + 1);
    if (previous !== null) pairs.set(`${previous} ${w}`, (pairs.get(`${previous} ${w}`) ?? 0) + 1);
    previous = /[.?!]["'\u201D\u2019)\]]*$/.test(raw) ? null : w;
  }
  return { words, pairs };
}

function flatPairs(state: VocabularyState): Map<string, { count: number; tick: number }> {
  const out = new Map<string, { count: number; tick: number }>();
  for (const [a, inner] of state.pairs) for (const [b, e] of inner) out.set(`${a} ${b}`, e);
  return out;
}

const order = (
  a: { count: number; tick: number; key: string },
  b: { count: number; tick: number; key: string },
) => a.count - b.count || a.tick - b.tick || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0);

function storeWith(shorthand: readonly (readonly [string, string])[]): VocabularyStore {
  const store = createVocabularyStore(memoryStorage());
  for (const [k, v] of shorthand) store.addShorthand(k, v);
  return store;
}

describe("vocabulary", () => {
  // Feature: suggestions-and-shorthand, Property 14: Learning counts exactly what was spoken
  it("learning counts exactly what was spoken", () => {
    fc.assert(
      fc.property(fc.array(spokenTextArb, { maxLength: 3 }), spokenTextArb, (history, text) => {
        const before = stateFrom(history, [], HUGE);
        const after = learnFromText(before, text, HUGE);
        const expected = expectedLearning(text);
        const keys = new Set([...before.words.keys(), ...after.words.keys()]);
        for (const word of keys) {
          expect(after.words.get(word)?.count ?? 0, word).toBe(
            (before.words.get(word)?.count ?? 0) + (expected.words.get(word) ?? 0),
          );
          if (!expected.words.has(word))
            expect(after.words.get(word)).toEqual(before.words.get(word));
        }
        const b = flatPairs(before);
        const a = flatPairs(after);
        for (const key of new Set([...b.keys(), ...a.keys()])) {
          expect(a.get(key)?.count ?? 0, key).toBe(
            (b.get(key)?.count ?? 0) + (expected.pairs.get(key) ?? 0),
          );
          if (!expected.pairs.has(key)) expect(a.get(key)).toEqual(b.get(key));
        }
        for (const word of after.words.keys()) expect(hasLetter(word)).toBe(true);
        expect(after.shorthand).toEqual(before.shorthand);
        if (expected.words.size === 0) expect(after).toBe(before);
      }),
      RUNS,
    );
  });

  // Feature: suggestions-and-shorthand, Property 16: The vocabulary stays within its limits and evicts the least used first
  it("stays within its limits and evicts the least used first", () => {
    fc.assert(
      fc.property(
        fc.array(spokenTextArb, { minLength: 1, maxLength: 10 }),
        fc.integer({ min: 0, max: 8 }),
        fc.integer({ min: 0, max: 8 }),
        (texts, maxWords, maxPairs) => {
          const limits = { maxWords, maxPairs };
          let state = EMPTY_VOCABULARY;
          for (const text of texts) {
            const unlimited = learnFromText(state, text, HUGE);
            const next = learnFromText(state, text, limits);
            expect(next.words.size).toBeLessThanOrEqual(maxWords);
            expect(flatPairs(next).size).toBeLessThanOrEqual(maxPairs);

            const kept = [...next.words].map(([key, e]) => ({ key, ...e }));
            const evicted = [...unlimited.words]
              .filter(([key]) => !next.words.has(key))
              .map(([key, e]) => ({ key, ...e }));
            for (const k of kept)
              expect(unlimited.words.get(k.key)).toEqual({ count: k.count, tick: k.tick });
            for (const e of evicted) for (const k of kept) expect(order(e, k)).toBeLessThan(0);

            const fullPairs = flatPairs(unlimited);
            const nextPairs = flatPairs(next);
            const keptPairs = [...nextPairs].map(([key, e]) => ({ key, ...e }));
            const evictedPairs = [...fullPairs]
              .filter(([key]) => !nextPairs.has(key))
              .map(([key, e]) => ({ key, ...e }));
            for (const e of evictedPairs)
              for (const k of keptPairs) expect(order(e, k)).toBeLessThan(0);
            for (const inner of next.pairs.values()) expect(inner.size).toBeGreaterThan(0);
            state = next;
          }
        },
      ),
      RUNS,
    );
  });

  // Feature: suggestions-and-shorthand, Property 17: Clearing forgets everything learned and keeps shorthand
  it("clearing forgets everything learned and keeps shorthand", () => {
    fc.assert(
      fc.property(
        fc.array(spokenTextArb, { maxLength: 6 }),
        shorthandEntriesArb,
        fc.array(messageArb, { minLength: 1, maxLength: 5 }),
        wordListArb,
        (texts, shorthand, messages, list) => {
          // Store half.
          const state = stateFrom(texts, shorthand);
          const cleared = clearLearned(state);
          expect(cleared.words.size).toBe(0);
          expect(cleared.pairs.size).toBe(0);
          expect(cleared.shorthand).toEqual(state.shorthand);

          // Engine half, through the store: speak, clear, compare with a store that never learned.
          const spoken = storeWith(shorthand);
          for (const text of texts) spoken.learnFromSpoken(text);
          spoken.clearLearned();
          const fresh = storeWith(shorthand);
          const index = buildWordIndex(list.join("\n"), TEST_BLOCKLIST_SET);
          const suggest = (store: VocabularyStore, message: string) => {
            const view = store.getView();
            return computeSuggestions({
              message,
              index,
              learned: view.learned,
              pairs: view.pairs,
              expanders: [
                createShorthandExpander(mergeShorthand(BUILT_IN, view.operatorShorthand)),
              ],
              blocklist: TEST_BLOCKLIST_SET,
            });
          };
          expect(spoken.getView().learned.size).toBe(0);
          expect(spoken.getView().pairs.size).toBe(0);
          expect(spoken.listShorthand()).toEqual(fresh.listShorthand());
          for (const message of messages)
            expect(suggest(spoken, message)).toEqual(suggest(fresh, message));
        },
      ),
      RUNS,
    );
  });

  // Feature: suggestions-and-shorthand, Property 18: Vocabulary serialisation round trip
  it("round-trips through serialisation", () => {
    fc.assert(
      fc.property(stateArb, (state) => {
        const json = JSON.stringify(serialiseVocabulary(state));
        const back = sanitiseVocabulary(JSON.parse(json));
        expect(back).toEqual(state);
        expect(JSON.stringify(serialiseVocabulary(back))).toBe(json);
        // Same state built with Maps in reverse insertion order serialises identically.
        const reversed: VocabularyState = {
          words: new Map([...state.words].reverse()),
          pairs: new Map(
            [...state.pairs].reverse().map(([k, inner]) => [k, new Map([...inner].reverse())]),
          ),
          shorthand: new Map([...state.shorthand].reverse()),
          tick: state.tick,
        };
        expect(JSON.stringify(serialiseVocabulary(reversed))).toBe(json);
      }),
      RUNS,
    );
  });

  // Feature: suggestions-and-shorthand, Property 19: Malformed stored vocabulary sanitises safely
  it("sanitises malformed stored vocabulary safely", () => {
    const junkTuple = fc.oneof(
      fc.anything(),
      fc.tuple(
        fc.constantFrom("constructor", "__proto__", "toString", "hasOwnProperty"),
        fc.integer({ min: 1, max: 9 }),
        fc.nat(),
      ),
      fc.tuple(
        wordArb,
        fc.oneof(fc.constant(0), fc.constant(-1), fc.double(), fc.constant(Number.MAX_VALUE)),
        fc.nat(),
      ),
      fc.tuple(wordArb, fc.integer({ min: 1, max: 9 })),
      fc.tuple(fc.string(), fc.integer({ min: 1, max: 9 }), fc.nat()),
      fc.tuple(wordArb, wordArb, fc.integer({ min: 1, max: 9 })),
      fc.tuple(tokenArb, fc.string()),
    );
    const letterWord = wordArb.filter((w) => hasLetter(w));
    const validWords = fc.uniqueArray(
      fc.tuple(letterWord, fc.integer({ min: 1, max: 50 }), fc.nat({ max: 100 })),
      {
        selector: ([w]) => w,
        maxLength: 8,
      },
    );
    const validPairs = fc.uniqueArray(
      fc.tuple(letterWord, letterWord, fc.integer({ min: 1, max: 50 }), fc.nat({ max: 100 })),
      {
        selector: ([a, b]) => `${a} ${b}`,
        maxLength: 8,
      },
    );
    const validShorthand = fc.uniqueArray(fc.tuple(wordArb, phraseArb), {
      selector: ([k]) => k,
      maxLength: 5,
    });
    const interleave = <T>(valid: readonly T[], junk: readonly unknown[]) => {
      const out: unknown[] = [];
      for (let i = 0; i < Math.max(valid.length, junk.length); i++) {
        if (i < junk.length) out.push(junk[i]);
        if (i < valid.length) out.push(valid[i]);
      }
      return out;
    };
    const recordArb = fc
      .tuple(
        validWords,
        validPairs,
        validShorthand,
        fc.array(junkTuple, { maxLength: 6 }),
        fc.anything(),
      )
      .map(([words, pairs, shorthand, junk, tick]) => ({
        value: {
          words: interleave(words, junk),
          pairs: interleave(pairs, junk),
          shorthand: interleave(shorthand, junk),
          tick,
        },
        words,
        pairs,
        shorthand,
      }));

    fc.assert(
      fc.property(
        fc.oneof(
          fc.anything().map((value) => ({ value, words: [], pairs: [], shorthand: [] })),
          recordArb,
        ),
        (sample) => {
          const state = sanitiseVocabulary(sample.value);
          expect(state.words.size).toBeLessThanOrEqual(5_000);
          for (const [w, e] of state.words) {
            expect(normaliseWord(w)).toBe(w);
            expect(hasLetter(w)).toBe(true);
            expect(Number.isSafeInteger(e.count) && e.count > 0).toBe(true);
            expect(Number.isSafeInteger(e.tick) && e.tick >= 0 && e.tick <= state.tick).toBe(true);
          }
          for (const [a, inner] of state.pairs) {
            for (const [b, e] of inner) {
              expect(normaliseWord(a) === a && normaliseWord(b) === b).toBe(true);
              expect(Number.isSafeInteger(e.count) && e.count > 0).toBe(true);
            }
          }
          for (const [k, v] of state.shorthand) expect(checkShorthandEntry(k, v)).toBeNull();
          // Every valid tuple survives (keys are unique and within the limits).
          for (const [w, count, tick] of sample.words) {
            const kept = state.words.get(w);
            expect(kept, w).toBeDefined();
            expect((kept?.count ?? 0) >= count).toBe(true);
            if (kept?.count === count) expect((kept.tick ?? 0) >= tick).toBe(true);
          }
          for (const [a, b] of sample.pairs) expect(state.pairs.get(a)?.has(b)).toBe(true);
          for (const [k] of sample.shorthand) expect(state.shorthand.has(k)).toBe(true);
        },
      ),
      RUNS,
    );
  });

  // Feature: suggestions-and-shorthand, Property 20: Operator shorthand entries are validated, listed and removable
  it("validates, lists and removes operator shorthand", () => {
    const keyArb = fc.oneof(tokenArb, fc.string({ maxLength: 4 }), fc.constant(""));
    const expansionArb = fc.oneof(
      phraseArb,
      fc.string({ maxLength: 6 }),
      fc.constant(""),
      fc.constant("a  b"),
    );
    fc.assert(
      fc.property(
        fc.array(fc.tuple(keyArb, expansionArb), { minLength: 1, maxLength: 6 }),
        (entries) => {
          const store = createVocabularyStore(memoryStorage());
          for (const [key, expansion] of entries) {
            const before = store.listShorthand();
            const result = store.addShorthand(key, expansion);
            const error = checkShorthandEntry(key, expansion);
            if (error === null) {
              expect(result).toEqual({ ok: true });
              expect(store.listShorthand()).toContainEqual([key.toLowerCase(), expansion]);
            } else {
              expect(result).toEqual({ ok: false, error });
              expect(store.listShorthand()).toEqual(before);
            }
          }
          for (const [key, expansion] of entries) {
            if (checkShorthandEntry(key, expansion) !== null) continue;
            store.removeShorthand(key);
            expect(store.listShorthand().some(([k]) => k === key.toLowerCase())).toBe(false);
          }
        },
      ),
      RUNS,
    );
  });

  // Shrunk counter-example from Property 19's first run: the generator offered "'" as a valid
  // word. It has no letter, so the sanitiser is right to drop the pair (Requirement 6.6).
  it("drops a stored pair whose first word is a lone apostrophe", () => {
    const state = sanitiseVocabulary({
      words: [],
      pairs: [["'", "a", 1, 0]],
      shorthand: [],
      tick: [],
    });
    expect(state.pairs.size).toBe(0);
    expect(state.tick).toBe(0);
  });

  it("uses endsSentence for sentence ends (sanity for the independent model)", () => {
    expect(endsSentence('go."')).toBe(true);
  });
});
