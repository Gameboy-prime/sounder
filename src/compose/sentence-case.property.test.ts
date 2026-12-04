import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { sentenceCase } from "./composer";
import { SUPPORTED_CHARS } from "../engine";

/** Whole words that are a pronoun I, including the incomplete contractions. */
const PRONOUN_WORDS = ["i", "i'm", "i'll", "i've", "i'd", "i'", "i'l", "i'v"] as const;
/** Words that contain or start with "i" but are not the pronoun. */
const LOOK_ALIKES = ["it", "is", "hi", "ill", "pi", "i2", "i'x"] as const;
const PUNCTUATION = [".", ",", "?", "!"] as const;
const SENTENCE_ENDS: ReadonlySet<string> = new Set([".", "?", "!"]);

/** A word in random case: each character is upper or lower case independently. */
function randomCase(word: string): fc.Arbitrary<string> {
  return fc
    .array(fc.boolean(), { minLength: word.length, maxLength: word.length })
    .map((upper) => Array.from(word, (ch, i) => (upper[i] ? ch.toUpperCase() : ch)).join(""));
}

interface Word {
  /** The word as keyed, in random case. */
  readonly text: string;
  /** Lower-case form, without punctuation. */
  readonly base: string;
  readonly pronoun: boolean;
  /** "", or one punctuation mark after the word. */
  readonly after: string;
}

const wordArb: fc.Arbitrary<Word> = fc
  .tuple(
    fc.oneof(
      fc.constantFrom(...PRONOUN_WORDS).map((base) => ({ base, pronoun: true })),
      fc.constantFrom(...LOOK_ALIKES).map((base) => ({ base, pronoun: false })),
    ),
    fc.option(fc.constantFrom(...PUNCTUATION), { nil: undefined }),
  )
  .chain(([{ base, pronoun }, punctuation]) =>
    randomCase(base).map((text): Word => ({ text, base, pronoun, after: punctuation ?? "" })),
  );

const wordsArb = fc.array(wordArb, { minLength: 1, maxLength: 12 });

/** Start offsets of each word in the joined message, and whether it starts a sentence. */
function layout(words: readonly Word[]): { offset: number; sentenceStart: boolean }[] {
  const result: { offset: number; sentenceStart: boolean }[] = [];
  let offset = 0;
  let sentenceStart = true;
  for (const word of words) {
    result.push({ offset, sentenceStart });
    offset += word.text.length + word.after.length + 1;
    sentenceStart = SENTENCE_ENDS.has(word.after);
  }
  return result;
}

const join = (words: readonly Word[]) => words.map((w) => w.text + w.after).join(" ");

const letterOrDigitArb = fc.constantFrom(
  ..."abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789",
);

/** Every codec character in both cases, plus the space. */
const ALPHABET = [...new Set([...SUPPORTED_CHARS].flatMap((ch) => [ch, ch.toLowerCase()]))];
/** Characters that end a word: anything here that is not a letter, digit or apostrophe. */
const BOUNDARY_CHARS = [" ", ...ALPHABET.filter((ch) => ch !== "'" && !/^[\p{L}\p{N}]$/u.test(ch))];

/** Arbitrary strings over ALPHABET, biased towards the pieces of a pronoun I so they occur often. */
const messageArb: fc.Arbitrary<string> = fc
  .array(
    fc.oneof(
      { weight: 4, arbitrary: fc.constantFrom(...ALPHABET, " ") },
      { weight: 3, arbitrary: fc.constantFrom("i", "I", "'", " ", "m", "l", "v", "e", "d", ".") },
    ),
    { maxLength: 30 },
  )
  .map((chars) => chars.join(""));

/** "" or a string ending in a word boundary character. */
const prefixArb: fc.Arbitrary<string> = fc.oneof(
  fc.constant(""),
  fc.tuple(messageArb, fc.constantFrom(...BOUNDARY_CHARS)).map(([m, end]) => m + end),
);

describe("sentence case", () => {
  // Feature: compose-screen, Property 20: The pronoun I is always capitalised
  it("Property 20: every pronoun I is I and every other mid-sentence i is i", () => {
    fc.assert(
      fc.property(wordsArb, (words) => {
        const message = join(words);
        const out = sentenceCase(message);
        layout(words).forEach(({ offset, sentenceStart }, w) => {
          const word = words[w] as Word;
          for (let k = 0; k < word.base.length; k++) {
            if (word.base[k] !== "i") continue;
            const actual = out[offset + k];
            if (word.pronoun && k === 0) expect(actual, `${message} -> ${out}`).toBe("I");
            else if (!(sentenceStart && k === 0)) expect(actual, `${message} -> ${out}`).toBe("i");
          }
        });
      }),
      { numRuns: 300 },
    );
  });

  // Feature: compose-screen, Property 20: The pronoun I is always capitalised
  it("Property 20: appending a letter or digit after a trailing lone i lower-cases it", () => {
    fc.assert(
      fc.property(
        fc.array(wordArb, { maxLength: 8 }),
        randomCase("i"),
        letterOrDigitArb,
        (before, lone, next) => {
          const words: Word[] = [...before, { text: lone, base: "i", pronoun: true, after: "" }];
          const message = join(words);
          const { offset, sentenceStart } = layout(words).at(-1) as {
            offset: number;
            sentenceStart: boolean;
          };
          expect(sentenceCase(message)[offset]).toBe("I");
          const appended = sentenceCase(message + next);
          expect(appended[offset], `${message + next} -> ${appended}`).toBe(
            sentenceStart ? "I" : "i",
          );
        },
      ),
      { numRuns: 300 },
    );
  });

  // Feature: compose-screen, Property 21: Sentence case is idempotent, case-blind and stable on completed words
  it("Property 21: idempotent, case-blind and keeps the letters", () => {
    fc.assert(
      fc.property(messageArb, (m) => {
        const once = sentenceCase(m);
        expect(sentenceCase(once)).toBe(once);
        expect(sentenceCase(m.toLowerCase())).toBe(once);
        expect(once.toLowerCase()).toBe(m.toLowerCase());
      }),
      { numRuns: 500 },
    );
  });

  // Feature: compose-screen, Property 21: Sentence case is idempotent, case-blind and stable on completed words
  it("Property 21: text up to a word boundary never changes when more is added", () => {
    fc.assert(
      fc.property(prefixArb, messageArb, (p, s) => {
        expect(
          sentenceCase(p + s).startsWith(sentenceCase(p)),
          `p=${JSON.stringify(p)} s=${JSON.stringify(s)}`,
        ).toBe(true);
      }),
      { numRuns: 500 },
    );
  });
});
