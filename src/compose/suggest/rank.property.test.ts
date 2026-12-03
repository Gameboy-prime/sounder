import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { ABSENT_RANK, compareCandidates } from "./rank";
import type { Candidate } from "./rank";
import { wordArb } from "./test-helpers";

const candidateArb: fc.Arbitrary<Candidate> = fc.record({
  text: wordArb,
  rank: fc.oneof(fc.integer({ min: 0, max: 50 }), fc.integer({ min: 0, max: ABSENT_RANK })),
  count: fc.oneof(fc.integer({ min: 0, max: 5 }), fc.integer({ min: 0, max: 200_000 })),
});

const sign = (n: number) => (n < 0 ? -1 : n > 0 ? 1 : 0);

describe("compareCandidates", () => {
  // Feature: suggestions-and-shorthand, Property 8: The candidate order is total, and use only ever helps
  it("is a total order in which use only ever helps", () => {
    fc.assert(
      fc.property(
        candidateArb,
        candidateArb,
        candidateArb,
        fc.integer({ min: 1, max: 1000 }),
        (a, b, c, extra) => {
          // Antisymmetric.
          expect(sign(compareCandidates(a, b))).toBe(-sign(compareCandidates(b, a)));
          // Transitive.
          if (compareCandidates(a, b) < 0 && compareCandidates(b, c) < 0) {
            expect(compareCandidates(a, c)).toBeLessThan(0);
          }
          // Zero only for equal texts.
          if (compareCandidates(a, b) === 0) expect(a.text).toBe(b.text);
          // Raising a count never moves a candidate after one it was before.
          if (compareCandidates(a, b) < 0) {
            expect(compareCandidates({ ...a, count: a.count + extra }, b)).toBeLessThan(0);
          }
          // Equal rank: spoken beats unspoken.
          const spoken = { ...a, count: Math.max(1, a.count) };
          const unspoken = { ...b, rank: a.rank, count: 0 };
          expect(compareCandidates(spoken, unspoken)).toBeLessThan(0);
        },
      ),
      { numRuns: 300 },
    );
  });
});
