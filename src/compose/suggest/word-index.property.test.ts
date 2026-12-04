import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { TEST_BLOCKLIST_SET, tokenArb, wordListArb } from "./test-helpers";
import { buildWordIndex, createWordIndexBuilder } from "./word-index";

function reference(list: readonly string[], blocklist: ReadonlySet<string>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of list) {
    const word = raw.toLowerCase();
    if (!/^[a-z']+$/.test(word) || seen.has(word)) continue;
    seen.add(word);
    if (blocklist.has(word)) continue;
    out.push(word);
  }
  return out;
}

describe("word index", () => {
  // Feature: suggestions-and-shorthand, Property 13: The word index agrees with a linear filter
  it("agrees with a linear filter, for any step size", () => {
    fc.assert(
      fc.property(
        wordListArb,
        tokenArb,
        fc.integer({ min: 0, max: 50 }),
        fc.integer({ min: 1, max: 40 }),
        (list, prefix, limit, stepSize) => {
          const text = list.join("\n");
          const filtered = reference(list, TEST_BLOCKLIST_SET);
          const index = buildWordIndex(text, TEST_BLOCKLIST_SET);
          const p = prefix.toLowerCase();
          const expected = filtered.filter((w) => w.startsWith(p)).slice(0, limit);
          expect(index.lookup(prefix, limit)).toEqual(expected);
          expect(index.size).toBe(filtered.length);
          filtered.forEach((word, i) => expect(index.rankOf(word)).toBe(i));

          const builder = createWordIndexBuilder(text, TEST_BLOCKLIST_SET);
          let steps = 0;
          while (!builder.step(stepSize)) steps++;
          expect(steps).toBeLessThanOrEqual(Math.ceil((list.length + 1) / stepSize));
          const stepped = builder.result();
          expect(stepped.lookup(prefix, limit)).toEqual(expected);
          expect(stepped.size).toBe(index.size);
          for (const word of filtered) expect(stepped.rankOf(word)).toBe(index.rankOf(word));
        },
      ),
      { numRuns: 300 },
    );
  });
});
