import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { TapeEntry } from "../../compose";
import { visibleTapeEntries } from "./tape-window";

describe("visibleTapeEntries", () => {
  // Feature: compose-screen, Property 17: The tape window keeps exactly what is recent
  it("Property 17: keeps exactly the entries within 8000 ms of now, in order", () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 0, max: 100_000 }), { maxLength: 50 }),
        fc.integer({ min: 0, max: 100_000 }),
        (stamps, now) => {
          const entries: TapeEntry[] = stamps.map((timestamp, i) => ({
            kind: "letter",
            letter: String.fromCharCode(65 + (i % 26)),
            timestamp,
          }));
          const visible = visibleTapeEntries(entries, now, 8000);
          const expected = entries.filter((e) => e.timestamp <= now && now - e.timestamp <= 8000);
          expect(visible).toEqual(expected);
        },
      ),
      { numRuns: 300 },
    );
  });
});
