/**
 * Property tests for the phrase parser and persistence shape (phrases-and-alarm design,
 * Properties 7 and 8).
 */
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { DEFAULT_PHRASES } from "../data";
import {
  PHRASE_LIST_MAX,
  PHRASE_MAX_LENGTH,
  normalisePhrase,
  parsePhrases,
  phraseKey,
  serialisePhrases,
} from "./phrases";
import type { PhraseList } from "./phrases";

// ---------------------------------------------------------------------------
// Generators
// ---------------------------------------------------------------------------

const ws = fc.constantFrom(" ", "  ", "\t", "\n", "\u00a0", "");

/** A string entry that may be valid, blank, padded, over 120 characters or a case variant. */
const stringEntry: fc.Arbitrary<string> = fc.oneof(
  fc.constantFrom(...DEFAULT_PHRASES),
  fc.constantFrom(...DEFAULT_PHRASES).map((s) => s.toUpperCase()),
  fc.constantFrom(...DEFAULT_PHRASES).map((s) => s.toLowerCase()),
  fc.tuple(ws, fc.string({ maxLength: 20 }), ws).map(([a, s, b]) => `${a}${s}${b}`),
  fc.constantFrom("", " ", "   ", "\t\n"),
  fc.string({ minLength: 110, maxLength: 140 }),
  fc.string({ unit: "grapheme", maxLength: 20 }),
);

/** Array entries mixing valid phrases, non-strings, blank strings, long strings and duplicates. */
const mixedEntry: fc.Arbitrary<unknown> = fc.oneof(
  { weight: 5, arbitrary: stringEntry },
  { weight: 1, arbitrary: fc.jsonValue() },
  {
    weight: 1,
    arbitrary: fc.constantFrom(null, 0, 1, true, false, [], {}, ["Yes"], { phrases: ["Yes"] }),
  },
);

const craftedArray = fc.array(mixedEntry, { maxLength: 50 });

/** Any JSON-like value, including objects whose `phrases` is a crafted array. */
const storedValue: fc.Arbitrary<unknown> = fc.oneof(
  fc.jsonValue(),
  fc.anything(),
  craftedArray.map((phrases) => ({ phrases })),
  fc
    .tuple(craftedArray, fc.dictionary(fc.string(), fc.jsonValue()))
    .map(([phrases, extra]) => ({ ...extra, phrases })),
  craftedArray,
  fc.constantFrom(
    undefined,
    null,
    "x",
    3,
    { phrases: "x" },
    { phrases: null },
    { phrases: {} },
    { phrases: [] },
  ),
);

const validList: fc.Arbitrary<PhraseList> = fc.oneof(
  craftedArray.map((phrases) => parsePhrases({ phrases })),
  fc.constantFrom<PhraseList>(
    [],
    DEFAULT_PHRASES,
    Array.from({ length: 30 }, (_, i) => `P ${i}`),
  ),
);

// ---------------------------------------------------------------------------
// Oracle, written independently of the implementation
// ---------------------------------------------------------------------------

function oracle(value: unknown): readonly string[] {
  const isObject = typeof value === "object" && value !== null;
  const phrases = isObject ? (value as Record<string, unknown>)["phrases"] : undefined;
  if (!Array.isArray(phrases)) return [...DEFAULT_PHRASES];
  const out: string[] = [];
  const keys: string[] = [];
  for (const entry of phrases) {
    if (typeof entry !== "string") continue;
    const words = entry.split(/\s+/).filter((w) => w !== "");
    const norm = words.join(" ");
    if (norm.length === 0 || norm.length > 120) continue;
    const key = norm.toLowerCase();
    if (keys.includes(key)) continue;
    keys.push(key);
    out.push(norm);
  }
  return out.slice(0, 30);
}

function expectValid(list: PhraseList): void {
  expect(Array.isArray(list)).toBe(true);
  expect(list.length).toBeLessThanOrEqual(PHRASE_LIST_MAX);
  for (const phrase of list) {
    expect(typeof phrase).toBe("string");
    expect(phrase).toBe(normalisePhrase(phrase));
    expect(phrase.length).toBeGreaterThanOrEqual(1);
    expect(phrase.length).toBeLessThanOrEqual(PHRASE_MAX_LENGTH);
  }
  expect(new Set(list.map(phraseKey)).size).toBe(list.length);
}

// ---------------------------------------------------------------------------

describe("phrase parser properties", () => {
  // Feature: phrases-and-alarm, Property 7: Parsing any stored value is total and keeps the valid entries
  it("Property 7: parsing any stored value is total, valid and matches the oracle", () => {
    fc.assert(
      fc.property(storedValue, (value) => {
        let result: PhraseList = [];
        expect(() => {
          result = parsePhrases(value);
        }).not.toThrow();
        expectValid(result);
        expect(result).toEqual(oracle(value));
      }),
      { numRuns: 500 },
    );
  });

  // Feature: phrases-and-alarm, Property 8: Persistence round trip
  it("Property 8: serialise, JSON and parse gives an equal list", () => {
    fc.assert(
      fc.property(validList, (list) => {
        expect(parsePhrases(JSON.parse(JSON.stringify(serialisePhrases(list))))).toEqual(list);
      }),
      { numRuns: 300 },
    );
  });

  it("Property 8: parsing is idempotent", () => {
    // Feature: phrases-and-alarm, Property 8: Persistence round trip
    fc.assert(
      fc.property(storedValue, (value) => {
        const once = parsePhrases(value);
        expect(parsePhrases(serialisePhrases(once))).toEqual(once);
      }),
      { numRuns: 300 },
    );
  });
});
