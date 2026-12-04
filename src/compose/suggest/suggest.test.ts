import { describe, expect, it } from "vitest";
import { BUILT_IN_SHORTHAND } from "../../data/shorthand";
import { createShorthandExpander, mergeShorthand } from "./expander";
import { computeSuggestions } from "./suggest";
import type { SuggestInput } from "./suggest";
import { buildWordIndex } from "./word-index";

const BLOCKLIST: ReadonlySet<string> = new Set(["bad"]);
const index = buildWordIndex(
  ["need", "water", "nurse", "now", "no", "help", "bad", "badge"].join("\n"),
  BLOCKLIST,
);
const expanders = [createShorthandExpander(mergeShorthand(BUILT_IN_SHORTHAND, []))];

function input(message: string, extra: Partial<SuggestInput> = {}): SuggestInput {
  return {
    message,
    index,
    learned: new Map(),
    pairs: new Map(),
    expanders,
    blocklist: BLOCKLIST,
    ...extra,
  };
}

describe("computeSuggestions in next-word mode", () => {
  it('"Wtr " offers the "water" expansion first, marked to replace the finished word', () => {
    const pairs = new Map([["wtr", new Map([["please", 2]])]]);
    expect(computeSuggestions(input("Wtr ", { pairs }))).toEqual([
      {
        kind: "expansion",
        text: "water",
        trigger: "Wtr",
        source: "shorthand",
        replaces: "finished-word",
      },
      { kind: "next-word", text: "please" },
    ]);
  });

  it('"Need " (a known word) offers next words only', () => {
    const pairs = new Map([
      [
        "need",
        new Map([
          ["water", 3],
          ["help", 1],
        ]),
      ],
    ]);
    expect(computeSuggestions(input("Need ", { pairs }))).toEqual([
      { kind: "next-word", text: "water" },
      { kind: "next-word", text: "help" },
    ]);
  });

  it('"Nu " with "nurse" learned offers "nurse" first, then the next words after "nu"', () => {
    const learned = new Map([["nurse", 2]]);
    const pairs = new Map([["nu", new Map([["help", 1]])]]);
    expect(computeSuggestions(input("Nu ", { learned, pairs }))).toEqual([
      { kind: "completion", text: "nurse", replaces: "finished-word" },
      { kind: "next-word", text: "help" },
    ]);
  });

  it('"Wtr, " has no finished word and offers only next words', () => {
    const pairs = new Map([["wtr", new Map([["please", 2]])]]);
    expect(computeSuggestions(input("Wtr, ", { pairs }))).toEqual([
      { kind: "next-word", text: "please" },
    ]);
  });

  it("a learned Blocklist word is offered for its prefix; a Blocklist word only in the word list is not", () => {
    expect(computeSuggestions(input("Ba")).map((s) => s.text)).toEqual(["badge"]);
    expect(
      computeSuggestions(input("Ba", { learned: new Map([["bad", 1]]) })).map((s) => s.text),
    ).toEqual(["badge", "bad"]);
  });
});
