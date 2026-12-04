import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { phraseArb, spokenTextArb, tokenArb, wordArb } from "./suggest/test-helpers";
import { checkShorthandEntry, endsSentence, hasLetter, normaliseWord } from "./suggest/tokens";
import {
  EMPTY_VOCABULARY,
  addShorthandEntry,
  learnFromText,
  sanitiseVocabulary,
  serialiseVocabulary,
} from "./vocabulary";
import type { VocabularyLimits, VocabularyState } from "./vocabulary";

const RUNS = { numRuns: 300 };
const HUGE: VocabularyLimits = { maxWords: 1_000_000, maxPairs: 1_000_000 };

const shorthandEntriesArb = fc.array(fc.tuple(wordArb, phraseArb), { maxLength: 6 });

function stateFrom(
  texts: readonly string[],
  shorthand: readonly (readonly [string, string])[],
  limits?: VocabularyLimits,
): VocabularyState {
  let state = EMPTY_VOCABULARY;
  for (const text of texts) state = learnFromText(state, text, limits);
  for (const [key, expansion] of shorthand) {
    const result = addShorthandEntry(state, key, expansion);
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
  for (const raw of text.split(/[ \t\n\r]+/).filter((token) => token !== "")) {
    const word = normaliseWord(raw);
    if (!/[a-z]/.test(word)) {
      previous = null;
      continue;
    }
    words.set(word, (words.get(word) ?? 0) + 1);
    if (previous !== null) {
      const pair = `${previous} ${word}`;
      pairs.set(pair, (pairs.get(pair) ?? 0) + 1);
    }
    previous = /[.?!]["'\u201D\u2019)\]]*$/.test(raw) ? null : word;
  }
  return { words, pairs };
}

function flatPairs(state: VocabularyState): Map<string, { count: number; tick: number }> {
  const out = new Map<string, { count: number; tick: number }>();
  for (const [first, inner] of state.pairs) {
    for (const [second, entry] of inner) out.set(`${first} ${second}`, entry);
  }
  return out;
}

const order = (
  a: { count: number; tick: number; key: string },
  b: { count: number; tick: number; key: string },
) => a.count - b.count || a.tick - b.tick || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0);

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
        const pairsBefore = flatPairs(before);
        const pairsAfter = flatPairs(after);
        for (const key of new Set([...pairsBefore.keys(), ...pairsAfter.keys()])) {
          expect(pairsAfter.get(key)?.count ?? 0, key).toBe(
            (pairsBefore.get(key)?.count ?? 0) + (expected.pairs.get(key) ?? 0),
          );
          if (!expected.pairs.has(key)) expect(pairsAfter.get(key)).toEqual(pairsBefore.get(key));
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

            const kept = [...next.words].map(([key, entry]) => ({ key, ...entry }));
            const evicted = [...unlimited.words]
              .filter(([key]) => !next.words.has(key))
              .map(([key, entry]) => ({ key, ...entry }));
            for (const keptWord of kept)
              expect(unlimited.words.get(keptWord.key)).toEqual({
                count: keptWord.count,
                tick: keptWord.tick,
              });
            for (const gone of evicted)
              for (const keptWord of kept) expect(order(gone, keptWord)).toBeLessThan(0);

            const fullPairs = flatPairs(unlimited);
            const nextPairs = flatPairs(next);
            const keptPairs = [...nextPairs].map(([key, entry]) => ({ key, ...entry }));
            const evictedPairs = [...fullPairs]
              .filter(([key]) => !nextPairs.has(key))
              .map(([key, entry]) => ({ key, ...entry }));
            for (const gone of evictedPairs)
              for (const keptPair of keptPairs) expect(order(gone, keptPair)).toBeLessThan(0);
            for (const inner of next.pairs.values()) expect(inner.size).toBeGreaterThan(0);
            state = next;
          }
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
            [...state.pairs].reverse().map(([key, inner]) => [key, new Map([...inner].reverse())]),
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
    const letterWord = wordArb.filter((word) => hasLetter(word));
    const validWords = fc.uniqueArray(
      fc.tuple(letterWord, fc.integer({ min: 1, max: 50 }), fc.nat({ max: 100 })),
      {
        selector: ([word]) => word,
        maxLength: 8,
      },
    );
    const validPairs = fc.uniqueArray(
      fc.tuple(letterWord, letterWord, fc.integer({ min: 1, max: 50 }), fc.nat({ max: 100 })),
      {
        selector: ([first, second]) => `${first} ${second}`,
        maxLength: 8,
      },
    );
    const validShorthand = fc.uniqueArray(fc.tuple(wordArb, phraseArb), {
      selector: ([key]) => key,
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
          for (const [word, entry] of state.words) {
            expect(normaliseWord(word)).toBe(word);
            expect(hasLetter(word)).toBe(true);
            expect(Number.isSafeInteger(entry.count) && entry.count > 0).toBe(true);
            expect(
              Number.isSafeInteger(entry.tick) && entry.tick >= 0 && entry.tick <= state.tick,
            ).toBe(true);
          }
          for (const [first, inner] of state.pairs) {
            for (const [second, entry] of inner) {
              expect(normaliseWord(first) === first && normaliseWord(second) === second).toBe(true);
              expect(Number.isSafeInteger(entry.count) && entry.count > 0).toBe(true);
            }
          }
          for (const [key, expansion] of state.shorthand) {
            expect(checkShorthandEntry(key, expansion)).toBeNull();
          }
          // Every valid tuple survives (keys are unique and within the limits).
          for (const [word, count, tick] of sample.words) {
            const kept = state.words.get(word);
            expect(kept, word).toBeDefined();
            expect((kept?.count ?? 0) >= count).toBe(true);
            if (kept?.count === count) expect((kept.tick ?? 0) >= tick).toBe(true);
          }
          for (const [first, second] of sample.pairs) {
            expect(state.pairs.get(first)?.has(second)).toBe(true);
          }
          for (const [key] of sample.shorthand) expect(state.shorthand.has(key)).toBe(true);
        },
      ),
      RUNS,
    );
  });

  // Shrunk counter-example from Property 19's first run: the generator offered "'" as a valid
  // word. It has no letter, so the sanitiser is right to drop the pair.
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

  it("treats a closing quote after a full stop as a sentence end, as the independent model does", () => {
    expect(endsSentence('go."')).toBe(true);
  });
});
