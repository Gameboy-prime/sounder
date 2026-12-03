import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { visiblePillCount } from "./suggestion-fit";

describe("visiblePillCount", () => {
  // Feature: suggestions-and-shorthand, Property 23: The strip shows the longest rank-order prefix that fits
  it("returns the largest prefix that fits in one row", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 800 }),
        fc.integer({ min: 0, max: 40 }),
        fc.array(fc.integer({ min: 1, max: 400 }), { maxLength: 3 }),
        (rowWidth, gap, widths) => {
          const k = visiblePillCount(rowWidth, widths, gap);
          const fits = (n: number) =>
            n === 0 || widths.slice(0, n).reduce((a, b) => a + b, 0) + (n - 1) * gap <= rowWidth;
          expect(fits(k)).toBe(true);
          for (let n = k + 1; n <= widths.length; n++) expect(fits(n)).toBe(false);
          expect(k).toBeGreaterThanOrEqual(0);
          expect(k).toBeLessThanOrEqual(widths.length);
        },
      ),
      { numRuns: 300 },
    );
  });
});
