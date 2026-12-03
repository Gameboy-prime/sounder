import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { mergeShorthand } from "./expander";
import { phraseArb, tokenArb } from "./test-helpers";

const entriesArb = fc.array(fc.tuple(tokenArb, phraseArb), { maxLength: 12 });

describe("mergeShorthand", () => {
  // Feature: suggestions-and-shorthand, Property 11: Operator shorthand overrides built-in shorthand
  it("uses the operator expansion when both have a key", () => {
    fc.assert(
      fc.property(entriesArb, entriesArb, (builtIn, operator) => {
        const merged = mergeShorthand(builtIn, operator);
        const last = (entries: [string, string][], key: string) =>
          entries.filter(([k]) => k.toLowerCase() === key).at(-1)?.[1];
        const keys = new Set([...builtIn, ...operator].map(([k]) => k.toLowerCase()));
        expect(new Set(merged.keys())).toEqual(keys);
        for (const key of keys) {
          expect(merged.get(key)).toBe(last(operator, key) ?? last(builtIn, key));
        }
      }),
      { numRuns: 300 },
    );
  });
});
