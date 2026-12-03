/**
 * Node performance check for the Suggest_Engine (Requirement 11.3): a full-size vocabulary,
 * the real word list and built-in shorthand, timed over thousands of messages.
 * Tests may read performance.now(); production code may not.
 *
 * Why this is stable on a shared two-core CI runner (offline-and-deploy Requirement 9):
 * - It asserts on the median and the 99th percentile of about 3,000 calls, never on one call.
 *   The 99th percentile ignores the 30 slowest calls, so a few garbage-collection pauses or a
 *   moment of CPU steal from a neighbour on the runner cannot fail it.
 * - 200 calls run first as a warm-up, so JIT compilation is not measured.
 * - It runs alone in the Vitest `perf` project, which `npm run test` starts only after the
 *   `unit` project has finished, with file parallelism off. No other test file competes for
 *   the two cores while it measures.
 *
 * Why the budget still means something on a fast machine:
 * - The budget (median under 2 ms, 99th percentile under 8 ms) is the phone budget from
 *   suggestions-and-shorthand Requirement 11.3, not a number tuned to this runner.
 * - The regressions that matter on a phone, such as scanning every learned word on each
 *   letter again, multiply the per-call cost. They show first in the 99th percentile, which
 *   on a laptop has about 30 times headroom and on the runner less, so they still fail here.
 * - The on-device cost is measured separately by the `perf` Playwright project, on the
 *   production build at 4× CPU throttling.
 *
 * No ratio guard (comparing against a reference workload timed on the same machine) is added:
 * how two different workloads respond to a busy machine is itself the noise this test avoids.
 * If the 20-run soak (.github/workflows/perf-soak.yml) ever fails, add one then.
 */
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { BLOCKLIST } from "../../data/blocklist";
import { BUILT_IN_SHORTHAND } from "../../data/shorthand";
import { WORD_LIST_TEXT } from "../../data/word-list";
import { createShorthandExpander, mergeShorthand } from "./expander";
import { summarise } from "./perf-stats";
import { computeSuggestions } from "./suggest";
import type { SuggestInput } from "./suggest";
import { messageArb } from "./test-helpers";
import { buildWordIndex } from "./word-index";

const words = WORD_LIST_TEXT.split("\n");
const blocklist = new Set(BLOCKLIST);
const index = buildWordIndex(WORD_LIST_TEXT, blocklist);

// 5,000 learned words and 20,000 pairs, drawn deterministically from the list.
const learned = new Map<string, number>();
for (let i = 0; i < 5_000; i++)
  learned.set(words[(i * 7919) % words.length] as string, 1 + (i % 17));
const pairs = new Map<string, Map<string, number>>();
for (let i = 0; i < 20_000; i++) {
  const first = words[(i * 104729) % 2_000] as string;
  const second = words[(i * 1299709) % words.length] as string;
  const inner = pairs.get(first) ?? new Map<string, number>();
  inner.set(second, 1 + (i % 9));
  pairs.set(first, inner);
}
const expanders = [createShorthandExpander(mergeShorthand(BUILT_IN_SHORTHAND, []))];

const input = (message: string): SuggestInput => ({
  message,
  index,
  learned,
  pairs,
  expanders,
  blocklist,
});

const WARM_UP_CALLS = 200;

describe("suggest performance", () => {
  it(
    "computes within the budget: median under 2 ms, 99th percentile under 8 ms",
    { retry: 2 },
    () => {
      const messages = fc.sample(messageArb, { numRuns: 2_000, seed: 42 });
      for (const word of words.slice(0, 200)) {
        for (let n = 1; n <= word.length; n++) messages.push(`I need ${word.slice(0, n)}`);
        messages.push(`${word[0]?.toUpperCase()}${word.slice(1)} `);
      }
      for (let i = 0; i < WARM_UP_CALLS; i++)
        computeSuggestions(input(messages[i % messages.length] as string));

      const times: number[] = [];
      for (const message of messages) {
        const start = performance.now();
        computeSuggestions(input(message));
        times.push(performance.now() - start);
      }
      const { count, median, p99 } = summarise(times);
      console.log(
        `suggest perf: ${count} calls, median ${median.toFixed(3)} ms, p99 ${p99.toFixed(3)} ms`,
      );
      expect(count).toBeGreaterThanOrEqual(2_000);
      expect(median).toBeLessThan(2);
      expect(p99).toBeLessThan(8);
    },
  );
});
