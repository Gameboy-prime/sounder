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
import {
  currentToken,
  endsSentence,
  finishedWord,
  normaliseWord,
  previousRaw,
  suggestMode,
} from "./tokens";
import { buildWordIndex } from "./word-index";
import type { WordIndex } from "./word-index";

const RUNS = { numRuns: 300 };

const indexArb: fc.Arbitrary<{ list: string[]; index: WordIndex | null }> = fc
  .tuple(wordListArb, fc.boolean())
  .map(([list, present]) => ({
    list,
    index: present ? buildWordIndex(list.join("\n"), TEST_BLOCKLIST_SET) : null,
  }));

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
  // Amended in the follow-up (item 2), requirement-driven (Requirement 19): Next_Word_Mode may
  // now start with Finished_Word_Suggestions, and only those carry `replaces`.
  it("gates kinds by mode", () => {
    fc.assert(
      fc.property(inputArb, (input) => {
        const list = computeSuggestions(input);
        const mode = suggestMode(input.message);
        if (input.message === "") expect(list).toEqual([]);
        if (mode === "completion") {
          for (const s of list) {
            expect(["completion", "expansion"]).toContain(s.kind);
            expect(s.replaces).toBeUndefined();
          }
        }
        if (mode === "next-word") {
          for (const s of list) {
            if (s.kind === "next-word") expect(s.replaces).toBeUndefined();
            else {
              expect(["completion", "expansion"]).toContain(s.kind);
              expect(s.replaces).toBe("finished-word");
            }
          }
          if (finishedWord(input.message) === null)
            for (const s of list) expect(s.kind).toBe("next-word");
          const raw = previousRaw(input.message) ?? "";
          if (endsSentence(raw)) {
            expect(list).toEqual([]);
            const pairs = new Map(input.pairs);
            pairs.set(normaliseWord(raw), new Map([["hello", 5]]));
            expect(computeSuggestions({ ...input, pairs })).toEqual([]);
          }
        }
      }),
      RUNS,
    );
  });

  // Feature: suggestions-and-shorthand, Property 6: List shape, and the Blocklist filters only the bundled list
  // Amended in the follow-up (item 5), at the user's request: the Blocklist no longer filters
  // learned words, pairs or expansions. Requirement-driven change of behaviour, not a weakening:
  // the test now states what must be offered (the result with an empty `blocklist` field) as
  // well as what must not (an unlearned Blocklist completion).
  it("returns at most three distinct suggestions, and the Blocklist filters only the bundled list", () => {
    fc.assert(
      fc.property(inputArb, (input) => {
        const list = computeSuggestions(input);
        expect(list.length).toBeLessThanOrEqual(MAX_SUGGESTIONS);
        const lower = list.map((s) => s.text.toLowerCase());
        expect(new Set(lower).size).toBe(lower.length);
        for (const s of list) {
          if (s.kind !== "completion") continue;
          if (TEST_BLOCKLIST_SET.has(s.text))
            expect(input.learned.get(s.text) ?? 0).toBeGreaterThan(0);
        }
        // The index was built with the Blocklist; the `blocklist` field changes nothing more.
        expect(computeSuggestions({ ...input, blocklist: new Set() })).toEqual(list);
      }),
      RUNS,
    );
  });

  it("offers a learned Blocklist word and a Blocklist expansion, but not an unlearned list word", () => {
    const index = buildWordIndex(["bad", "badge"].join("\n"), TEST_BLOCKLIST_SET);
    const base = { index, pairs: new Map(), blocklist: TEST_BLOCKLIST_SET };
    expect(
      texts(computeSuggestions({ ...base, message: "Ba", learned: new Map(), expanders: [] })),
    ).toEqual(["badge"]);
    // "bad" is not in the index (it was dropped at build time), so it ranks as an absent word.
    expect(
      texts(
        computeSuggestions({
          ...base,
          message: "Ba",
          learned: new Map([["bad", 1]]),
          expanders: [],
        }),
      ),
    ).toEqual(["badge", "bad"]);
    const expanders = [createShorthandExpander(mergeShorthand([["bd", "bad"]], []))];
    expect(
      computeSuggestions({ ...base, message: "Bd", learned: new Map(), expanders })[0],
    ).toMatchObject({
      kind: "expansion",
      text: "bad",
    });
  });

  // Feature: suggestions-and-shorthand, Property 7: Completion ranking matches a brute-force model
  it("ranks completions like a brute-force model", () => {
    fc.assert(
      fc.property(
        indexArb,
        learnedArb,
        expandersArb,
        completionMessageArb,
        ({ list, index }, learned, expanders, message) => {
          const token = currentToken(message);
          const t = token.toLowerCase();
          const actual = computeSuggestions({
            message,
            index,
            learned,
            pairs: new Map(),
            expanders,
            blocklist: TEST_BLOCKLIST_SET,
          });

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
            if (index)
              for (const w of words) if (w.startsWith(t) && w.length > t.length) pool.add(w);
            for (const [w, c] of learned)
              if (c > 0 && /^[a-z']+$/.test(w) && w.startsWith(t) && w.length > t.length)
                pool.add(w);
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
          // Follow-up (item 5), requirement-driven: no Blocklist filter on learned words or
          // expansions. List words are already absent from the index (`filteredList`).
          for (const s of [
            ...expansions,
            ...scored.map((x): Suggestion => ({ kind: "completion", text: x.w })),
          ]) {
            if (seen.has(s.text.toLowerCase())) continue;
            seen.add(s.text.toLowerCase());
            expected.push(s);
            if (expected.length === MAX_SUGGESTIONS) break;
          }
          const completionsOf = (l: readonly Suggestion[]) =>
            l.filter((s) => s.kind === "completion").map((s) => s.text);
          expect(completionsOf(actual)).toEqual(completionsOf(expected));
          if (index === null)
            for (const w of completionsOf(actual)) expect((learned.get(w) ?? 0) > 0).toBe(true);
        },
      ),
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
          const last =
            useKey && keys.length > 0
              ? (keys[pick % keys.length] as string)
              : (head.at(-1) ?? "hello");
          const message = sentenceCase([...head.slice(0, -1), last + mark].join(" ") + " ");
          const raw = previousRaw(message) ?? "";
          const actual = computeSuggestions({
            message,
            index,
            learned: new Map(),
            pairs,
            expanders: [],
            blocklist: TEST_BLOCKLIST_SET,
          });
          if (endsSentence(raw)) {
            expect(actual).toEqual([]);
            return;
          }
          const position = new Map(filteredList(list).map((w, i) => [w, i]));
          const rank = (w: string) => (index ? position.get(w) : undefined) ?? ABSENT_RANK;
          // Follow-up (item 5), requirement-driven: the Blocklist no longer filters pairs.
          // Follow-up (item 2), requirement-driven (Requirement 19.4): the next words follow the
          // Finished_Word_Suggestions, minus texts those already offer, in the slots they leave.
          const finishedTexts = actual.filter((s) => s.replaces === "finished-word");
          const prefixLength = finishedTexts.length;
          // With no expanders and no learned words, the only Finished_Word_Suggestions are
          // completions of a Finished_Word that is not in the index.
          const fw = finishedWord(message);
          if (fw === null || (index !== null && position.has(fw.toLowerCase())))
            expect(finishedTexts).toEqual([]);
          for (const s of finishedTexts) expect(s.kind).toBe("completion");
          expect(actual.slice(0, prefixLength)).toEqual(finishedTexts);
          const offered = new Set(finishedTexts.map((s) => s.text.toLowerCase()));
          const expected = [...(pairs.get(normaliseWord(raw)) ?? new Map<string, number>())]
            .sort(
              ([wa, ca], [wb, cb]) =>
                cb - ca || rank(wa) - rank(wb) || (wa < wb ? -1 : wa > wb ? 1 : 0),
            )
            .map(([w]) => w)
            .filter((w) => !offered.has(w))
            .slice(0, MAX_SUGGESTIONS - prefixLength);
          const nextWords = actual.slice(prefixLength);
          expect(texts(nextWords)).toEqual(expected);
          for (const s of nextWords) expect(s).toEqual({ kind: "next-word", text: s.text });
          // No history: no next words, over any index; only the Finished_Word_Suggestions remain.
          expect(
            computeSuggestions({
              message,
              index,
              learned: new Map(),
              pairs: new Map(),
              expanders: [],
              blocklist: TEST_BLOCKLIST_SET,
            }),
          ).toEqual(finishedTexts);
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
            message = sentenceCase(
              `${message0.slice(0, message0.length - currentToken(message0).length)}${key}`,
            );
          }
          const shorthandExpander = createShorthandExpander(mergeShorthand(shorthand, []));
          const expanders = [shorthandExpander, ...fakes];
          const actual = computeSuggestions({
            message,
            index,
            learned,
            pairs: new Map(),
            expanders,
            blocklist: TEST_BLOCKLIST_SET,
          });
          const firstCompletion = actual.findIndex((s) => s.kind === "completion");
          const lastExpansion = actual.map((s) => s.kind).lastIndexOf("expansion");
          if (firstCompletion !== -1) expect(lastExpansion).toBeLessThan(firstCompletion);

          // Expander order: expected order of every non-empty, distinct expansion text.
          // Follow-up (item 5), requirement-driven: expansions are no longer Blocklist-filtered.
          const token = currentToken(message);
          const order: string[] = [];
          for (const e of expanders) {
            for (const c of e.expand({ message, token })) {
              if (c.text.trim() === "" || order.includes(c.text.toLowerCase())) continue;
              order.push(c.text.toLowerCase());
            }
          }
          const got = actual.filter((s) => s.kind === "expansion").map((s) => s.text.toLowerCase());
          expect(got).toEqual(order.slice(0, got.length));
          expect(got.length).toBe(Math.min(order.length, MAX_SUGGESTIONS));

          const expansion = mergeShorthand(shorthand, []).get(token.toLowerCase());
          if (expansion !== undefined) {
            expect(actual[0]).toMatchObject({
              kind: "expansion",
              text: expansion,
              trigger: token,
              source: "shorthand",
            });
            expect(
              actual.filter(
                (s) => s.kind === "completion" && s.text.toLowerCase() === expansion.toLowerCase(),
              ),
            ).toEqual([]);
          }
        },
      ),
      RUNS,
    );
  });

  // Feature: suggestions-and-shorthand, Property 12: Suggestions are deterministic and independent of insertion order
  it("is deterministic and independent of insertion order", () => {
    const uniqueLearned = fc.uniqueArray(fc.tuple(wordArb, fc.integer({ min: 1, max: 30 })), {
      selector: ([w]) => w,
      maxLength: 30,
    });
    const uniquePairs = fc.uniqueArray(
      fc.tuple(wordArb, wordArb, fc.integer({ min: 1, max: 30 })),
      {
        selector: ([a, b]) => `${a} ${b}`,
        maxLength: 40,
      },
    );
    const uniqueShorthand = fc.uniqueArray(fc.tuple(wordArb, phraseArb), {
      selector: ([k]) => k,
      maxLength: 10,
    });
    fc.assert(
      fc.property(
        messageArb,
        indexArb,
        uniqueLearned,
        uniquePairs,
        uniqueShorthand,
        fc.array(fc.nat(), { minLength: 80, maxLength: 80 }),
        (message, { index }, learnedEntries, pairEntries, shorthand, keys) => {
          const shuffle = <T>(items: readonly T[]) =>
            items
              .map((item, i) => ({ item, key: keys[i % keys.length] as number, i }))
              .sort((a, b) => a.key - b.key || b.i - a.i)
              .map(({ item }) => item);
          const build = (
            le: typeof learnedEntries,
            pe: typeof pairEntries,
            sh: typeof shorthand,
          ): SuggestInput => {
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
          expect(
            computeSuggestions(
              build(shuffle(learnedEntries), shuffle(pairEntries), shuffle(shorthand)),
            ),
          ).toEqual(first);
          expect(
            computeSuggestions(
              build(
                [...learnedEntries].reverse(),
                [...pairEntries].reverse(),
                [...shorthand].reverse(),
              ),
            ),
          ).toEqual(first);
        },
      ),
      RUNS,
    );
  });

  // Feature: suggestions-and-shorthand, Property 25: Next_Word_Mode order: expansions, unknown-word completions, then next words
  it("orders Next_Word_Mode as expansions, unknown-word completions, then next words", () => {
    // Finished_Words biased towards shorthand keys and prefixes of learned and list words.
    const caseOf = (word: string, flips: readonly boolean[]) =>
      [...word].map((ch, i) => (flips[i % flips.length] ? ch.toUpperCase() : ch)).join("");
    fc.assert(
      fc.property(
        indexArb,
        learnedArb,
        pairsArb,
        shorthandArb,
        fc.array(expanderArb, { maxLength: 2 }),
        messageArb,
        fc.constantFrom("shorthand", "learned", "list", "pair", "token"),
        fc.nat(),
        fc.nat({ max: 8 }),
        fc.array(fc.boolean(), { minLength: 1, maxLength: 4 }),
        tokenArb,
        (
          { list, index },
          learned,
          pairs,
          shorthand,
          fakes,
          head0,
          source,
          pick,
          cut,
          flips,
          randomToken,
        ) => {
          const pool: Record<string, readonly string[]> = {
            shorthand: shorthand.map(([k]) => k),
            learned: [...learned.keys()],
            list: list.filter((w) => /^[a-z']+$/.test(w)),
            pair: [...pairs.keys()],
          };
          const choices = pool[source] ?? [];
          let word: string;
          if (source === "token" || choices.length === 0) {
            word = randomToken;
          } else {
            const full = choices[pick % choices.length] as string;
            // Whole words for shorthand keys and pairs, prefixes (or whole words) otherwise.
            word =
              source === "shorthand" || source === "pair"
                ? full
                : full.slice(0, Math.max(1, full.length - (cut % full.length)));
          }
          word = caseOf(word, flips);
          const head = head0 === "" || head0.endsWith(" ") ? head0 : `${head0} `;
          const message = sentenceCase(`${head}${word} `);
          const expanders = [createShorthandExpander(mergeShorthand(shorthand, [])), ...fakes];
          const input: SuggestInput = {
            message,
            index,
            learned,
            pairs,
            expanders,
            blocklist: TEST_BLOCKLIST_SET,
          };
          const actual = computeSuggestions(input);
          const raw = previousRaw(message) ?? "";
          if (endsSentence(raw)) {
            expect(actual).toEqual([]);
            return;
          }

          // Reference.
          const words = filteredList(list);
          const position = new Map(words.map((w, i) => [w, i]));
          const rank = (w: string) => (index ? position.get(w) : undefined) ?? ABSENT_RANK;
          const f = /^[A-Za-z']+$/.test(raw) ? raw : null;
          const forFinished: Suggestion[] = [];
          if (f !== null) {
            for (const e of expanders) {
              for (const c of e.expand({ message, token: f })) {
                if (c.text.trim() === "") continue;
                forFinished.push({
                  kind: "expansion",
                  text: c.text,
                  trigger: f,
                  source: e.id,
                  replaces: "finished-word",
                });
              }
            }
            const lower = f.toLowerCase();
            const known = (index !== null && position.has(lower)) || (learned.get(lower) ?? 0) > 0;
            if (!known) {
              for (const s of computeSuggestions({ ...input, message: message.trimEnd() })) {
                if (s.kind === "completion") forFinished.push({ ...s, replaces: "finished-word" });
              }
            }
          }
          const next = [...(pairs.get(normaliseWord(raw)) ?? new Map<string, number>())]
            .sort(
              ([wa, ca], [wb, cb]) =>
                cb - ca || rank(wa) - rank(wb) || (wa < wb ? -1 : wa > wb ? 1 : 0),
            )
            .map(([w]): Suggestion => ({ kind: "next-word", text: w }));
          const seen = new Set<string>();
          const expected: Suggestion[] = [];
          for (const s of [...forFinished, ...next]) {
            if (seen.has(s.text.toLowerCase())) continue;
            seen.add(s.text.toLowerCase());
            expected.push(s);
            if (expected.length === MAX_SUGGESTIONS) break;
          }
          expect(actual).toEqual(expected);

          // In particular: a shorthand key's expansion comes first.
          const expansion =
            f === null ? undefined : mergeShorthand(shorthand, []).get(f.toLowerCase());
          if (expansion !== undefined) {
            expect(actual[0]).toEqual({
              kind: "expansion",
              text: expansion,
              trigger: f,
              source: "shorthand",
              replaces: "finished-word",
            });
          }
          // A Known_Word with no expansion gives next words only.
          if (f !== null && forFinished.length === 0)
            for (const s of actual) expect(s.kind).toBe("next-word");
        },
      ),
      RUNS,
    );
  });

  it('offers the expansion of "wtr" first after the word pause, mid-sentence', () => {
    const expanders = [createShorthandExpander(mergeShorthand([["wtr", "water"]], []))];
    const list = computeSuggestions({
      message: "I need wtr ",
      index: null,
      learned: new Map(),
      pairs: new Map(),
      expanders,
      blocklist: TEST_BLOCKLIST_SET,
    });
    expect(list[0]).toEqual({
      kind: "expansion",
      text: "water",
      trigger: "wtr",
      source: "shorthand",
      replaces: "finished-word",
    });
  });

  it("phrases used in tests are well formed", () => {
    fc.assert(fc.property(phraseArb, (p) => /^[a-z']+( [a-z']+)*$/.test(p)));
  });
});
