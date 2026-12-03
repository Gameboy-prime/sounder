/**
 * Shared fast-check generators for suggestion tests. Never imported by production code.
 *
 * Words use a small alphabet so prefixes collide often and every branch is exercised.
 */

import * as fc from "fast-check";
import { sentenceCase } from "../composer";
import type { Expander } from "./expander";

/** A fixed test blocklist whose words the generators produce often. */
export const TEST_BLOCKLIST: readonly string[] = ["bad", "dab", "fed"];
export const TEST_BLOCKLIST_SET: ReadonlySet<string> = new Set(TEST_BLOCKLIST);

const SMALL = "abcdefgh'".split("");
const FULL = "abcdefghijklmnopqrstuvwxyz'".split("");

/** A lower-case word of Word_Characters, length 1 to 8. */
export const wordArb: fc.Arbitrary<string> = fc.oneof(
  {
    weight: 4,
    arbitrary: fc
      .array(fc.constantFrom(...SMALL), { minLength: 1, maxLength: 5 })
      .map((c) => c.join("")),
  },
  {
    weight: 1,
    arbitrary: fc
      .array(fc.constantFrom(...FULL), { minLength: 1, maxLength: 8 })
      .map((c) => c.join("")),
  },
  { weight: 1, arbitrary: fc.constantFrom(...TEST_BLOCKLIST) },
);

function mixCase(word: string, flips: readonly boolean[]): string {
  return [...word]
    .map((ch, i) => (flips[i % Math.max(1, flips.length)] ? ch.toUpperCase() : ch))
    .join("");
}

/** A token as typed: mixed case, sometimes with a character that is not a Word_Character. */
export const tokenArb: fc.Arbitrary<string> = fc.oneof(
  {
    weight: 5,
    arbitrary: fc
      .tuple(wordArb, fc.array(fc.boolean(), { minLength: 1, maxLength: 8 }))
      .map(([w, f]) => mixCase(w, f)),
  },
  {
    weight: 1,
    arbitrary: fc
      .tuple(wordArb, fc.constantFrom("1", ".", ",", "?", "-", "@"), fc.nat({ max: 8 }))
      .map(
        ([w, mark, at]) => w.slice(0, at % (w.length + 1)) + mark + w.slice(at % (w.length + 1)),
      ),
  },
);

/** A message in Sentence_Case satisfying the Composer invariants, in any of the three modes. */
export const messageArb: fc.Arbitrary<string> = fc
  .tuple(
    fc.array(fc.tuple(tokenArb, fc.constantFrom("", "", "", ",", ".", "?", "!", '."')), {
      maxLength: 5,
    }),
    fc.constantFrom("", " "),
  )
  .map(([parts, tail]) => {
    const body = parts.map(([token, mark]) => token + mark).join(" ");
    return sentenceCase(body === "" ? "" : body + tail);
  });

/** A raw word list: words plus repeats, mixed case and non-word strings, up to 300 entries. */
export const wordListArb: fc.Arbitrary<string[]> = fc.array(
  fc.oneof(
    { weight: 8, arbitrary: wordArb },
    { weight: 1, arbitrary: tokenArb },
    { weight: 1, arbitrary: fc.string({ maxLength: 4 }).filter((s) => !s.includes("\n")) },
  ),
  { maxLength: 300 },
);

/** Learned_Vocabulary entries, including words absent from any list and blocklisted words. */
export const learnedArb: fc.Arbitrary<Map<string, number>> = fc
  .array(fc.tuple(wordArb, fc.integer({ min: 1, max: 30 })), { maxLength: 30 })
  .map((entries) => new Map(entries));

/** Word_Pairs, including blocklisted words. */
export const pairsArb: fc.Arbitrary<Map<string, Map<string, number>>> = fc
  .array(fc.tuple(wordArb, wordArb, fc.integer({ min: 1, max: 30 })), { maxLength: 40 })
  .map((entries) => {
    const pairs = new Map<string, Map<string, number>>();
    for (const [first, second, count] of entries) {
      const inner = pairs.get(first) ?? new Map<string, number>();
      inner.set(second, count);
      pairs.set(first, inner);
    }
    return pairs;
  });

/** A phrase of Word_Character runs joined by single spaces. */
export const phraseArb: fc.Arbitrary<string> = fc
  .array(wordArb, { minLength: 1, maxLength: 3 })
  .map((words) => words.join(" "));

/** Shorthand entries (key, expansion), including blocklisted expansions. */
export const shorthandArb: fc.Arbitrary<[string, string][]> = fc.array(
  fc.tuple(wordArb, phraseArb),
  {
    maxLength: 10,
  },
);

/** A fake Expander that returns fixed outputs for every token. */
export const expanderArb: fc.Arbitrary<Expander> = fc
  .tuple(fc.constantFrom("a", "b", "c", "sentence"), fc.array(phraseArb, { maxLength: 3 }))
  .map(([id, outputs]): Expander => ({
    id,
    expand: () => outputs.map((text) => ({ text })),
  }));

/** Spoken text mixing words, ".?!,", digits, quotes and spacing. */
export const spokenTextArb: fc.Arbitrary<string> = fc
  .array(
    fc.tuple(
      fc.oneof(
        { weight: 6, arbitrary: tokenArb },
        { weight: 1, arbitrary: fc.constantFrom("911", "3", "-", '"', "...") },
      ),
      fc.constantFrom("", "", ".", "?", "!", ",", '"', '."'),
      fc.constantFrom(" ", " ", "  ", "\n"),
    ),
    { maxLength: 12 },
  )
  .map((parts) => parts.map(([word, mark, space]) => word + mark + space).join(""));
