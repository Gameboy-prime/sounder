// Feature: morse-engine, Property 10: Scan index validity and full rotation

import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import { reduce } from "./scan.js";
import type { ScanState } from "./types.js";

function applyNextN(initial: ScanState, steps: number): ScanState {
  let state = initial;
  for (let i = 0; i < steps; i++) {
    state = reduce(state, { type: "next" }).state;
  }
  return state;
}

// ---------------------------------------------------------------------------
// Property 10a: Scan index validity
//
// For all list lengths n > 0 and all finite step counts, applying that many
// "next" actions always keeps the index in [0, n − 1].
// ---------------------------------------------------------------------------

describe("Property 10: Scan index validity", () => {
  it("index stays in [0, listLength − 1] for any number of next steps", () => {
    // Feature: morse-engine, Property 10: Scan index validity and full rotation
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 100 }),  // listLength
        fc.integer({ min: 0, max: 1000 }), // steps
        (listLength, steps) => {
          const initial: ScanState = { listLength, index: 0 };
          const final = applyNextN(initial, steps);
          expect(final.index).toBeGreaterThanOrEqual(0);
          expect(final.index).toBeLessThanOrEqual(listLength - 1);
          return true;
        },
      ),
      { numRuns: 500 },
    );
  });

  it("starting from any valid index, index stays valid after any number of steps", () => {
    // Feature: morse-engine, Property 10: Scan index validity (arbitrary start)
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 50 }).chain(listLength =>
          fc.integer({ min: 0, max: listLength - 1 }).map(index => ({
            listLength,
            index,
          })),
        ),
        fc.integer({ min: 0, max: 500 }),
        (initial, steps) => {
          const final = applyNextN(initial, steps);
          expect(final.index).toBeGreaterThanOrEqual(0);
          expect(final.index).toBeLessThanOrEqual(initial.listLength - 1);
          return true;
        },
      ),
      { numRuns: 500 },
    );
  });
});

// ---------------------------------------------------------------------------
// Property 10b: Full rotation
//
// For all list lengths n > 0, applying exactly n "next" actions starting
// from index 0 returns the index to 0.
// ---------------------------------------------------------------------------

describe("Property 10: Full rotation", () => {
  it("n next steps on a list of length n returns to index 0", () => {
    // Feature: morse-engine, Property 10: Scan index validity and full rotation
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 200 }),
        (listLength) => {
          const initial: ScanState = { listLength, index: 0 };
          const final = applyNextN(initial, listLength);
          expect(final.index).toBe(0);
          return true;
        },
      ),
      { numRuns: 300 },
    );
  });

  it("2n next steps also returns to index 0", () => {
    // Feature: morse-engine, Property 10: Full rotation (double)
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 100 }),
        (listLength) => {
          const initial: ScanState = { listLength, index: 0 };
          const final = applyNextN(initial, listLength * 2);
          expect(final.index).toBe(0);
          return true;
        },
      ),
      { numRuns: 300 },
    );
  });
});

// ---------------------------------------------------------------------------
// Property 10c: Empty list safety
// ---------------------------------------------------------------------------

describe("Property 10: Empty list safety", () => {
  it("any number of next steps on an empty list returns index 0 without throwing", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 100 }),
        (steps) => {
          const initial: ScanState = { listLength: 0, index: 0 };
          const final = applyNextN(initial, steps);
          expect(final.index).toBe(0);
          return true;
        },
      ),
      { numRuns: 100 },
    );
  });
});
