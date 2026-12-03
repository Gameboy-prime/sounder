import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { composerReduce } from "./composer";
import { stateArb } from "./test-helpers";

/** Phrase text with any padding; the trimmed text is never empty. */
const phraseTextArb = fc
  .tuple(
    fc.constantFrom("", " ", "  ", "\t", "\n "),
    fc.oneof(
      fc.constantFrom(
        "Yes",
        "No",
        "Thank you",
        "I need help",
        "I am in pain",
        "Please wait",
        "I love you",
      ),
      fc.string({ minLength: 1, maxLength: 140 }),
      fc.string({ unit: "grapheme", minLength: 1, maxLength: 40 }),
    ),
    fc.constantFrom("", " ", "   ", "\n"),
  )
  .map(([before, body, after]) => before + body + after)
  .filter((text) => text.trim() !== "");

describe("composer log-phrase", () => {
  // Feature: phrases-and-alarm, Property 9: Logging a phrase changes only the log
  it("leaves message and tape unchanged and appends exactly one trimmed entry", () => {
    fc.assert(
      fc.property(
        stateArb,
        phraseTextArb,
        fc.integer({ min: 0, max: 1_000_000 }),
        fc.integer({ min: 0, max: 4_102_444_800_000 }),
        (state, text, timestamp, spokenAt) => {
          const result = composerReduce(state, { type: "log-phrase", text, timestamp }, spokenAt);
          expect(result.state.message).toBe(state.message);
          expect(result.state.tape).toBe(state.tape);
          expect(result.state.log).toHaveLength(state.log.length + 1);
          expect(result.state.log.slice(0, state.log.length)).toEqual(state.log);
          expect(result.state.log[state.log.length]).toEqual({
            text: text.trim(),
            timestamp,
            spokenAt,
          });
          expect(result.events).toEqual([{ type: "phrase-spoken", text: text.trim() }]);
          expect(result.events.some((e) => e.type === "spoken")).toBe(false);
          // The input state is not changed.
          expect(state.log.every((entry) => result.state.log.includes(entry))).toBe(true);
        },
      ),
      { numRuns: 200 },
    );
  });
});
