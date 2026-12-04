/**
 * Property test for the lesson event mapper: every keyer output has exactly one meaning in a
 * lesson, and only keyed SOS raises the alarm.
 */
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { keyerOutputArb } from "../../compose/test-helpers";
import { lessonEventFor } from "./keyer-to-lesson";

describe("lesson event mapper", () => {
  it("Feature: code-health, Property 7: each keyer output maps to one lesson meaning", () => {
    fc.assert(
      fc.property(keyerOutputArb, (output) => {
        const step = lessonEventFor(output);
        const isSos = output.type === "command" && output.value === "cmd:alarm";
        expect(step === "alarm").toBe(isSos);
        expect(step === null).toBe(output.type === "space");
        if (step === "alarm" || step === null) return;
        // A letter is heard as a letter; anything that is not a letter or an element is wrong.
        if (output.type === "character") {
          expect(step).toEqual({ event: { type: "letter", value: output.value }, cue: "letter" });
        } else if (output.type === "command" || output.type === "rejected") {
          expect(step).toEqual({ event: { type: "wrong" }, cue: "rejected" });
        } else {
          expect(step.cue).toBeNull();
        }
      }),
      { numRuns: 300 },
    );
  });
});
