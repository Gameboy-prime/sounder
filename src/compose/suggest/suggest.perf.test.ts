/**
 * Node performance check for the Suggest_Engine (Requirement 11.3): a full-size vocabulary,
 * the real word list and built-in shorthand, timed over thousands of messages.
 * Tests may read performance.now(); production code may not.
 */
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { BLOCKLIST } from "../../data/blocklist";
import { BUILT_IN_SHORTHAND } from "../../data/shorthand";
import { WORD_LIST_TEXT } from "../../data/word-list";
import { createShorthandExpander, mergeShorthand } from "./expander";
import { computeSuggestions } from "./suggest";
import type { SuggestInput } from "./suggest";
import { messageArb } from "./test-helpers";
import { buildWordIndex } from "./word-index";

const words = WORD_LIST_TEXT.split("\n");
const blocklist = new Set(BLOCKLIST);
const index = buildWordIndex(WORD_LIST_TEXT, blocklist);

// 5,000 learned words and 20,000 pairs, drawn deterministically from the list.
const learned = new Map<string, number>();
for (let i = 0; i < 5_000; i++) learned.set(words[(i * 7919) % words.length] as string, 1 + (i % 17));
const pairs = new Map<string, Map<string, number>>();
for (let i = 0; i < 20_000; i++) {
  const first = words[(i * 104729) % 2_000] as string;
  const second = words[(i * 1299709) % words.length] as string;
  const inner = pairs.get(first) ?? new Map<string, number>();
  inner.set(second, 1 + (i % 9));
  pairs.set(first, inner);
}
const expanders = [createShorthandExpander(mergeShorthand(BUILT_IN_SHORTHAND, []))];

const input = (message: string): SuggestInput => ({ message, index, learned, pairs, expanders, blocklist });

function percentile(sorted: readonly number[], p: number): number {
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] as number;
}

describe("suggest performance", () => {
  it("computes within the budget: median under 2 ms, 99th percentile under 8 ms", { retry: 2 }, () => {
    const messages = fc.sample(messageArb, { numRuns: 2_000, seed: 42 });
    for (const word of words.slice(0, 200)) {
      for (let n = 1; n <= word.length; n++) messages.push(`I need ${word.slice(0, n)}`);
      messages.push(`${word[0]?.toUpperCase()}${word.slice(1)} `);
    }
    for (let i = 0; i < 200; i++) computeSuggestions(input(messages[i % messages.length] as string));

    const times: number[] = [];
    for (const message of messages) {
      const start = performance.now();
      computeSuggestions(input(message));
      times.push(performance.now() - start);
    }
    times.sort((a, b) => a - b);
    const median = percentile(times, 0.5);
    const p99 = percentile(times, 0.99);
    console.log(`suggest perf: ${times.length} calls, median ${median.toFixed(3)} ms, p99 ${p99.toFixed(3)} ms`);
    expect(median).toBeLessThan(2);
    expect(p99).toBeLessThan(8);
  });
});
