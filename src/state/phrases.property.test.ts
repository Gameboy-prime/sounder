/**
 * Property tests for the phrase operations and restore defaults (phrases-and-alarm design, Properties 1 to 6).
 */
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { DEFAULT_PHRASES } from "../data";
import {
  PHRASE_LIST_MAX,
  PHRASE_MAX_LENGTH,
  addPhrase,
  addRejection,
  deletePhrase,
  movePhraseUp,
  normalisePhrase,
  parsePhrases,
  phraseKey,
  restoreDefaultPhrases,
} from "./phrases";
import type { AddRejection, PhraseList } from "./phrases";
import { createPhrasesStore } from "./phrases-store";
import { memoryStorage } from "./test-helpers";

// ---------------------------------------------------------------------------
// Generators (design, Testing Strategy)
// ---------------------------------------------------------------------------

const whitespace = fc.constantFrom(" ", "  ", "\t", "\n", "\u00a0", "\u3000", "");

const caseVariant = fc
  .tuple(
    fc.constantFrom(...DEFAULT_PHRASES),
    fc.array(fc.boolean(), { minLength: 20, maxLength: 20 }),
  )
  .map(([text, flips]) =>
    [...text]
      .map((ch, i) => (flips[i % flips.length] ? ch.toUpperCase() : ch.toLowerCase()))
      .join(""),
  );

const padded = fc
  .tuple(
    whitespace,
    fc.oneof(fc.constantFrom(...DEFAULT_PHRASES), fc.string({ maxLength: 20 })),
    whitespace,
    whitespace,
  )
  .map(([before, text, inner, after]) => `${before}${text.replace(/ /g, ` ${inner}`)}${after}`);

const longText = fc.string({ minLength: 100, maxLength: 140 });

/** Phrase text: defaults, case variants, padded text, 100 to 140 characters, unicode. */
const phraseText: fc.Arbitrary<string> = fc.oneof(
  fc.constantFrom(...DEFAULT_PHRASES),
  caseVariant,
  padded,
  longText,
  fc.string({ unit: "grapheme", maxLength: 30 }),
  fc.string({ unit: "binary", maxLength: 30 }),
);

const fullList = Array.from({ length: PHRASE_LIST_MAX }, (_, i) => `Phrase ${i + 1}`);

/** Valid lists from parsePhrases, always including lengths 0, 1, 29 and 30. */
const validList: fc.Arbitrary<PhraseList> = fc.oneof(
  fc.uniqueArray(phraseText, { maxLength: 40 }).map((phrases) => parsePhrases({ phrases })),
  fc.constantFrom<PhraseList>([], ["Yes"], fullList.slice(0, 29), fullList, DEFAULT_PHRASES),
);

type Op =
  | { readonly type: "add"; readonly text: string }
  | { readonly type: "move"; readonly index: number }
  | { readonly type: "delete"; readonly index: number };

const position = fc.oneof(
  fc.integer({ min: -3, max: 35 }),
  fc.integer(),
  fc.constantFrom(0.5, Number.NaN, Infinity),
);

const op: fc.Arbitrary<Op> = fc.oneof(
  phraseText.map((text): Op => ({ type: "add", text })),
  position.map((index): Op => ({ type: "move", index })),
  position.map((index): Op => ({ type: "delete", index })),
);

function apply(list: PhraseList, o: Op): { list: PhraseList; accepted: boolean } {
  switch (o.type) {
    case "add": {
      const r = addPhrase(list, o.text);
      return { list: r.list, accepted: r.ok };
    }
    case "move":
      return { list: movePhraseUp(list, o.index), accepted: false };
    case "delete":
      return { list: deletePhrase(list, o.index), accepted: false };
  }
}

function expectValid(list: PhraseList): void {
  expect(list.length).toBeLessThanOrEqual(PHRASE_LIST_MAX);
  for (const phrase of list) {
    expect(phrase).toBe(normalisePhrase(phrase));
    expect(phrase.length).toBeGreaterThanOrEqual(1);
    expect(phrase.length).toBeLessThanOrEqual(PHRASE_MAX_LENGTH);
  }
  expect(new Set(list.map(phraseKey)).size).toBe(list.length);
}

const isInside = (list: PhraseList, i: number) => Number.isInteger(i) && i >= 0 && i < list.length;

// ---------------------------------------------------------------------------

describe("phrase operations properties", () => {
  // Feature: phrases-and-alarm, Property 1: Phrase lists stay valid under any operations
  it("Property 1: lists stay valid and inputs unchanged under any operations", () => {
    fc.assert(
      fc.property(
        fc.oneof(validList, fc.constant(DEFAULT_PHRASES)),
        fc.array(op, { maxLength: 60 }),
        (start, ops) => {
          expectValid(start);
          let list = start;
          for (const o of ops) {
            const before = [...list];
            const next = apply(list, o).list;
            expect(list).toEqual(before);
            expectValid(next);
            list = next;
          }
        },
      ),
      { numRuns: 300 },
    );
  });

  // Feature: phrases-and-alarm, Property 2: Only accepted adds and valid deletes change the length
  it("Property 2: only accepted adds and valid deletes change the length", () => {
    fc.assert(
      fc.property(validList, fc.array(op, { maxLength: 60 }), (start, ops) => {
        let list = start;
        for (const o of ops) {
          const { list: next, accepted } = apply(list, o);
          if (o.type === "add") {
            expect(next.length - list.length).toBe(accepted ? 1 : 0);
            if (!accepted) expect(next).toBe(list);
          } else if (o.type === "delete") {
            const inside = isInside(list, o.index);
            expect(next.length - list.length).toBe(inside ? -1 : 0);
            if (!inside) expect(next).toBe(list);
          } else {
            expect(next.length).toBe(list.length);
            if (!isInside(list, o.index) || o.index === 0) expect(next).toBe(list);
          }
          list = next;
        }
      }),
      { numRuns: 300 },
    );
  });

  // Feature: phrases-and-alarm, Property 3: Add appends the normalised text or gives the first reason
  it("Property 3: add appends the normalised text or gives the oracle's first reason", () => {
    const oracle = (list: PhraseList, text: string): AddRejection | null => {
      const trimmed = text.trim();
      if (trimmed.length === 0) return "empty";
      const norm = trimmed.split(/\s+/).join(" ");
      const key = norm.toLowerCase();
      for (const p of list)
        if (p.trim().split(/\s+/).join(" ").toLowerCase() === key) return "duplicate";
      if (norm.length > 120) return "too-long";
      if (list.length >= 30) return "full";
      return null;
    };
    fc.assert(
      fc.property(validList, phraseText, (list, text) => {
        const expected = oracle(list, text);
        const result = addPhrase(list, text);
        expect(addRejection(list, text)).toBe(expected);
        if (expected === null) {
          expect(result.ok).toBe(true);
          if (!result.ok) return;
          expect(result.list.length).toBe(list.length + 1);
          expect(result.list.slice(0, list.length)).toEqual(list);
          expect(result.list[list.length]).toBe(normalisePhrase(text));
          expect(result.index).toBe(list.length);
        } else {
          expect(result).toEqual({ ok: false, list, reason: expected });
          expect(result.list).toBe(list);
        }
      }),
      { numRuns: 500 },
    );
  });

  // Feature: phrases-and-alarm, Property 4: Move up is an adjacent swap
  it("Property 4: move up is an adjacent swap and keeps the same entries", () => {
    fc.assert(
      fc.property(validList, position, (list, i) => {
        const result = movePhraseUp(list, i);
        expect([...result].sort()).toEqual([...list].sort());
        if (Number.isInteger(i) && i > 0 && i < list.length) {
          const swapped = [...list];
          [swapped[i - 1], swapped[i]] = [list[i] as string, list[i - 1] as string];
          expect(result).toEqual(swapped);
        } else {
          expect(result).toBe(list);
        }
      }),
      { numRuns: 300 },
    );
  });

  it("Property 4: move up at every inside index is an adjacent swap", () => {
    // Feature: phrases-and-alarm, Property 4: Move up is an adjacent swap
    fc.assert(
      fc.property(
        validList
          .filter((l) => l.length >= 2)
          .chain((list) =>
            fc.tuple(fc.constant(list), fc.integer({ min: 1, max: list.length - 1 })),
          ),
        ([list, i]) => {
          const result = movePhraseUp(list, i);
          expect(result[i - 1]).toBe(list[i]);
          expect(result[i]).toBe(list[i - 1]);
          expect(result.filter((_, j) => j !== i && j !== i - 1)).toEqual(
            list.filter((_, j) => j !== i && j !== i - 1),
          );
        },
      ),
      { numRuns: 200 },
    );
  });

  // Feature: phrases-and-alarm, Property 5: Delete removes one entry and keeps the order
  it("Property 5: delete removes one entry and keeps the order", () => {
    fc.assert(
      fc.property(
        validList
          .filter((l) => l.length >= 1)
          .chain((list) =>
            fc.tuple(fc.constant(list), fc.integer({ min: 0, max: list.length - 1 })),
          ),
        ([list, i]) => {
          const before = [...list];
          expect(deletePhrase(list, i)).toEqual(list.slice(0, i).concat(list.slice(i + 1)));
          expect(list).toEqual(before);
        },
      ),
      { numRuns: 300 },
    );
  });

  // Feature: phrases-and-alarm, Property 6: Restore defaults gives the default list
  it("Property 6: restore defaults gives the default list, in the ops and in a seeded store", () => {
    fc.assert(
      fc.property(validList, (list) => {
        const before = [...list];
        expect(restoreDefaultPhrases()).toEqual(DEFAULT_PHRASES);
        const storage = memoryStorage({
          "sounder:v1:phrases": JSON.stringify({ state: { phrases: list }, version: 1 }),
        });
        const store = createPhrasesStore(storage);
        expect(store.getPhrases()).toEqual(list);
        store.restoreDefaults();
        expect(store.getPhrases()).toEqual(DEFAULT_PHRASES);
        expect(createPhrasesStore(storage).getPhrases()).toEqual(DEFAULT_PHRASES);
        expect(list).toEqual(before);
      }),
      { numRuns: 200 },
    );
  });
});
