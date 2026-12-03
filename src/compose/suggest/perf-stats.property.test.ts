// Feature: offline-and-deploy, Property 9: Percentile is a nearest-rank order statistic
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { percentile } from "./perf-stats";

const valuesArb = fc.array(fc.double({ noNaN: true, noDefaultInfinity: true }), { minLength: 1, maxLength: 200 });
const pArb = fc.double({ min: 0, max: 1, noNaN: true });

describe("Property 9: percentile is a nearest-rank order statistic", () => {
  it("returns the sorted element at the nearest-rank index, monotone in p, permutation-invariant, input untouched", () => {
    fc.assert(
      fc.property(
        valuesArb,
        pArb,
        pArb,
        fc.infiniteStream(fc.nat()),
        (values, a, b, picks) => {
          const [p, q] = a <= b ? [a, b] : [b, a];
          const copy = [...values];
          const result = percentile(values, p);
          expect(values).toEqual(copy);
          expect(values).toContain(result);
          const sorted = [...values].sort((x, y) => x - y);
          expect(result).toBe(sorted[Math.min(values.length - 1, Math.floor(values.length * p))]);
          expect(result).toBeLessThanOrEqual(percentile(values, q));

          // A deterministic shuffle driven by the generated stream.
          const shuffled = [...values];
          const stream = picks[Symbol.iterator]();
          for (let i = shuffled.length - 1; i > 0; i--) {
            const j = (stream.next().value as number) % (i + 1);
            [shuffled[i], shuffled[j]] = [shuffled[j] as number, shuffled[i] as number];
          }
          // Numeric equality: 0 and -0 compare equal in the sort, so either may come back.
          expect(percentile(shuffled, p) === result).toBe(true);
        },
      ),
      { numRuns: 200 },
    );
  });
});
