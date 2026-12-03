import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { sentenceCase } from "../composer";
import { createShorthandExpander, mergeShorthand } from "./expander";
import type { Expander } from "./expander";
import { ABSENT_RANK, COUNT_CAP } from "./rank";
import { MAX_SUGGESTIONS, computeSuggestions } from "./suggest";
import type { SuggestInput, Suggestion } from "./suggest";
import {
  TEST_BLOCKLIST_SET,
  expanderArb,
  learnedArb,
  messageArb,
  pairsArb,
  phraseArb,
  shorthandArb,
  tokenArb,
  wordArb,
  wordListArb,
} from "./test-helpers";
import { currentToken, endsSentence, normaliseWord, previousRaw, suggestMode } from "./tokens";
import { buildWordIndex } from "./word-index";
import type { WordIndex } from "./word-index";

const RUNS = { numRuns: 300 };

const indexArb: fc.Arbitrary<{ list: string[]; index: WordIndex | null }> = fc
  .tuple(wordListArb, fc.boolean())
  .map(([list, present]) => ({ list, index: present ? buildWordIndex(list.join("\n"), TEST_BLOCKLIST_SET) : null }));

const expandersArb: fc.Arbitrary<Expander[]> = fc
  .tuple(shorthandArb, fc.array(expanderArb, { maxLength: 2 }))
  .map(([shorthand, fakes]) => [createShorthandExpander(mergeShorthand(shorthand, [])), ...fakes]);

const inputArb: fc.Arbitrary<SuggestInput> = fc
  .tuple(messageArb, indexArb, learnedArb, pairsArb, expandersArb)
  .map(([message, { index }, learned, pairs, expanders]) => ({
    message,
    index,
    learned,
    pairs,
    expanders,
    blocklist: TEST_BLOCKLIST_SET,
  }));

/** A Completion_Mode message whose token is a generated token. */
const completionMessageArb = fc
  .tuple(messageArb, tokenArb)
  .map(([head, token]) => sentenceCase(head === "" ? token : `${head.trimEnd()} ${token}`));

const texts = (list: readonly Suggestion[]) => list.map((s) => s.text);

function filteredList(list: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of list) {
    const w = raw.toLowerCase();
    if (!/^[a-z']+$/.test(w) || seen.has(w)) continue;
    seen.add(w);
    if (!TEST_BLOCKLIST_SET.has(w)) out.push(w);
  }
  return out;
}

const allowed = (text: string) => text.split(" ").every((w) => !TEST_BLOCKLIST_SET.has(normaliseWord(w)));

describe("computeSuggestions", () => {
  // Feature: suggestions-and-shorthand, Property 4: Completions extend the token and are lower case
  it("completions extend the token and are lower case", () => {
    fc.assert(
      fc.property(inputArb, completionMessageArb, (input, message) => {
        const token = currentToken(message);
        const list = computeSuggestions({ ...input, message });
        for (const s of list.filter((x) => x.kind === "completion")) {
          expect(s.text.toLowerCase().startsWith(token.toLowerCase())).toBe(true);
          expect(s.text.length).toBeGreaterThan(token.length);
          expect(s.text).toBe(s.text.toLowerCase());
        }
        if (!/^[A-Za-z']+$/.test(token)) {
          expect(list.some((s) => s.kind === "completion")).toBe(false);
        }
      }),
      RUNS,
    );
  });

  // Feature: suggestions-and-shorthand, Property 5: Mode gating
  it("gates kinds by mode", () => {
    fc.assert(
      fc.property(inputArb, (input) => {
        const list = computeSuggestions(input);
        const mode = suggestMode(input.message);
        if (input.message === "") expect(list).toEqual([]);
        if (mode === "completion") {
          for (const s of list) expect(["completion", "expansion"]).toContain(s.kind);
        }
        if (mode === "next-word") {
          for (const s of list) expect(s.kind).toBe("next-word");
          const raw = previousRaw(input.message) ?? "";
          if (endsSentence(raw)) {
            const pairs = new Map(input.pairs);
            pairs.set(normaliseWord(raw), new Map([["hello", 5]]));
            expect(computeSuggestions({ ...input, pairs })).toEqual([]);
          }
        }
      }),
      RUNS,
    );
  });

  // Feature: suggestions-and-shorthand, Property 6: List shape and the Blocklist
  it("returns at most three distinct suggestions and no blocklisted word", () => {
    fc.assert(
      fc.property(inputArb, (input) => {
        const list = computeSuggestions(input);
        expect(list.length).toBeLessThanOrEqual(MAX_SUGGESTIONS);
        const lower = list.map((s) => s.text.toLowerCase());
        expect(new Set(lower).size).toBe(lower.length);
        for (const s of list) {
          for (const word of s.text.split(" ")) expect(TEST_BLOCKLIST_SET.has(normaliseWord(word))).toBe(false);
        }
      }),
      RUNS,
    );
  });

  // Feature: suggestions-and-shorthand, Property 7: Completion ranking matches a brute-force model
  it("ranks completions like a brute-force model", () => {
    fc.assert(
      fc.property(indexArb, learnedArb, expandersArb, completionMessageArb, ({ list, index }, learned, expanders, message) => {
        const token = currentToken(message);
        const t = token.toLowerCase();
        const actual = computeSuggestions({ message, index, learned, pairs: new Map(), expanders, blocklist: TEST_BLOCKLIST_SET });

        const expansions: Suggestion[] = expanders.flatMap((e) =>
          e
            .expand({ message, token })
            .filter((c) => c.text.trim() !== "")
            .map((c): Suggestion => ({ kind: "expansion", text: c.text })),
        );
        const words = filteredList(list);
        const position = new Map(words.map((w, i) => [w, i]));
        const pool = new Set<string>();
        if (/^[A-Za-z']+$/.test(token)) {
          if (index) for (const w of words) if (w.startsWith(t) && w.length > t.length) pool.add(w);
          for (const [w, c] of learned) if (c > 0 && /^[a-z']+$/.test(w) && w.startsWith(t) && w.length > t.length) pool.add(w);
        }
        const scored = [...pool].map((w) => ({
          w,
          rank: BigInt((index ? position.get(w) : undefined) ?? ABSENT_RANK),
          count: BigInt(Math.min(COUNT_CAP, learned.get(w) ?? 0)),
        }));
        scored.sort((a, b) => {
          const left = (a.rank + 1n) * (1n + b.count) ** 2n;
          const right = (b.rank + 1n) * (1n + a.count) ** 2n;
          if (left !== right) return left < right ? -1 : 1;
          if (a.rank !== b.rank) return a.rank < b.rank ? -1 : 1;
          return a.w < b.w ? -1 : a.w > b.w ? 1 : 0;
        });
        const seen = new Set<string>();
        const expected: Suggestion[] = [];
        for (const s of [...expansions, ...scored.map((x): Suggestion => ({ kind: "completion", text: x.w }))]) {
          if (!allowed(s.text) || seen.has(s.text.toLowerCase())) continue;
          seen.add(s.text.toLowerCase());
          expected.push(s);
          if (expected.length === MAX_SUGGESTIONS) break;
        }
        const completionsOf = (l: readonly Suggestion[]) => l.filter((s) => s.kind === "completion").map((s) => s.text);
        expect(completionsOf(actual)).toEqual(completionsOf(expected));
        if (index === null) for (const w of completionsOf(actual)) expect((learned.get(w) ?? 0) > 0).toBe(true);
      }),
      RUNS,
    );
  });

  // Feature: suggestions-and-shorthand, Property 9: Next-word suggestions come from the operator's pairs, in order
  it("suggests next words from the operator's pairs only, in order", () => {
    fc.assert(
      fc.property(
        pairsArb,
        indexArb,
        fc.array(tokenArb, { minLength: 0, maxLength: 3 }),
        fc.constantFrom("", ",", ""),
        fc.nat(),
        fc.boolean(),
        (pairs, { list, index }, head, mark, pick, useKey) => {
          const keys = [...pairs.keys()];
          const last = useKey && keys.length > 0 ? (keys[pick % keys.length] as string) : (head.at(-1) ?? "hello");
          const message = sentenceCase([...head.slice(0, -1), last + mark].join(" ") + " ");
          const raw = previousRaw(message) ?? "";
          const actual = computeSuggestions({ message, index, learned: new Map(), pairs, expanders: [], blocklist: TEST_BLOCKLIST_SET });
          if (endsSentence(raw)) {
            expect(actual).toEqual([]);
            return;
          }
          const position = new Map(filteredList(list).map((w, i) => [w, i]));
          const rank = (w: string) => (index ? position.get(w) : undefined) ?? ABSENT_RANK;
          const expected = [...(pairs.get(normaliseWord(raw)) ?? new Map<string, number>())]
            .filter(([w]) => allowed(w))
            .sort(([wa, ca], [wb, cb]) => cb - ca || rank(wa) - rank(wb) || (wa < wb ? -1 : wa > wb ? 1 : 0))
            .slice(0, MAX_SUGGESTIONS)
            .map(([w]) => w);
          expect(texts(actual)).toEqual(expected);
          for (const s of actual) expect(s.kind).toBe("next-word");
          // No history: nothing, over any index.
          expect(computeSuggestions({ message, index, learned: new Map(), pairs: new Map(), expanders: [], blocklist: TEST_BLOCKLIST_SET })).toEqual([]);
        },
      ),
      RUNS,
    );
  });

  // Feature: suggestions-and-shorthand, Property 10: Expansions come first, in Expander order
  it("puts expansions first, in Expander order", () => {
    fc.assert(
      fc.property(
        indexArb,
        learnedArb,
        fc.array(expanderArb, { maxLength: 3 }),
        shorthandArb,
        completionMessageArb,
        fc.nat(),
        fc.boolean(),
        ({ index }, learned, fakes, shorthand, message0, pick, useKey) => {
          let message = message0;
          if (useKey && shorthand.length > 0) {
            const key = (shorthand[pick % shorthand.length] as [string, string])[0];
            message = sentenceCase(`${message0.slice(0, message0.length - currentToken(message0).length)}${key}`);
          }
          const shorthandExpander = createShorthandExpander(mergeShorthand(shorthand, []));
          const expanders = [shorthandExpander, ...fakes];
          const actual = computeSuggestions({ message, index, learned, pairs: new Map(), expanders, blocklist: TEST_BLOCKLIST_SET });
          const firstCompletion = actual.findIndex((s) => s.kind === "completion");
          const lastExpansion = actual.map((s) => s.kind).lastIndexOf("expansion");
          if (firstCompletion !== -1) expect(lastExpansion).toBeLessThan(firstCompletion);

          // Expander order: expected order of every allowed, distinct expansion text.
          const token = currentToken(message);
          const order: string[] = [];
          for (const e of expanders) {
            for (const c of e.expand({ message, token })) {
              if (c.text.trim() === "" || !allowed(c.text) || order.includes(c.text.toLowerCase())) continue;
              order.push(c.text.toLowerCase());
            }
          }
          const got = actual.filter((s) => s.kind === "expansion").map((s) => s.text.toLowerCase());
          expect(got).toEqual(order.slice(0, got.length));
          expect(got.length).toBe(Math.min(order.length, MAX_SUGGESTIONS));

          const expansion = mergeShorthand(shorthand, []).get(token.toLowerCase());
          if (expansion !== undefined && allowed(expansion)) {
            expect(actual[0]).toMatchObject({ kind: "expansion", text: expansion, trigger: token, source: "shorthand" });
            expect(actual.filter((s) => s.kind === "completion" && s.text.toLowerCase() === expansion.toLowerCase())).toEqual([]);
          }
        },
      ),
      RUNS,
    );
  });

  // Feature: suggestions-and-shorthand, Property 12: Suggestions are deterministic and independent of insertion order
  it("is deterministic and independent of insertion order", () => {
    const uniqueLearned = fc.uniqueArray(fc.tuple(wordArb, fc.integer({ min: 1, max: 30 })), { selector: ([w]) => w, maxLength: 30 });
    const uniquePairs = fc.uniqueArray(fc.tuple(wordArb, wordArb, fc.integer({ min: 1, max: 30 })), {
      selector: ([a, b]) => `${a} ${b}`,
      maxLength: 40,
    });
    const uniqueShorthand = fc.uniqueArray(fc.tuple(wordArb, phraseArb), { selector: ([k]) => k, maxLength: 10 });
    fc.assert(
      fc.property(
        messageArb,
        indexArb,
        uniqueLearned,
        uniquePairs,
        uniqueShorthand,
        fc.array(fc.nat(), { minLength: 80, maxLength: 80 }),
        (message, { index }, learnedEntries, pairEntries, shorthand, keys) => {
          const shuffle = <T,>(items: readonly T[]) =>
            items.map((item, i) => ({ item, key: keys[i % keys.length] as number, i }))
              .sort((a, b) => a.key - b.key || b.i - a.i)
              .map(({ item }) => item);
          const build = (le: typeof learnedEntries, pe: typeof pairEntries, sh: typeof shorthand): SuggestInput => {
            const pairs = new Map<string, Map<string, number>>();
            for (const [a, b, c] of pe) {
              const inner = pairs.get(a) ?? new Map<string, number>();
              inner.set(b, c);
              pairs.set(a, inner);
            }
            return {
              message,
              index,
              learned: new Map(le),
              pairs,
              expanders: [createShorthandExpander(mergeShorthand([["ty", "thank you"]], sh))],
              blocklist: TEST_BLOCKLIST_SET,
            };
          };
          const a = build(learnedEntries, pairEntries, shorthand);
          const first = computeSuggestions(a);
          expect(computeSuggestions(a)).toEqual(first);
          expect(computeSuggestions(build(shuffle(learnedEntries), shuffle(pairEntries), shuffle(shorthand)))).toEqual(first);
          expect(computeSuggestions(build([...learnedEntries].reverse(), [...pairEntries].reverse(), [...shorthand].reverse()))).toEqual(first);
        },
      ),
      RUNS,
    );
  });

  it("phrases used in tests are well formed", () => {
    fc.assert(fc.property(phraseArb, (p) => /^[a-z']+( [a-z']+)*$/.test(p)));
  });
});
