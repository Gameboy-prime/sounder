import * as fc from "fast-check";
import { describe, it, expect } from "vitest";
import { composerReduce, sentenceCase } from "./composer";
import { characterArb, elementArb, stateArb } from "./test-helpers";

describe("composer entry", () => {
  // Feature: compose-screen, Property 1: Elements never touch the Message
  it("Property 1: elements never touch the message", () => {
    fc.assert(
      fc.property(
        stateArb,
        elementArb,
        fc.array(elementArb, { minLength: 1, maxLength: 8 }),
        fc.nat(),
        (state, value, sequence, timestamp) => {
          const result = composerReduce(state, { type: "element", value, sequence, timestamp });
          expect(result.state.message).toBe(state.message);
          expect(result.state.log).toEqual(state.log);
          expect(result.state.tape).toHaveLength(state.tape.length + 1);
          expect(result.state.tape.at(-1)).toMatchObject({
            kind: "element",
            element: value,
            timestamp,
          });
          expect(result.events).toEqual([]);
        },
      ),
      { numRuns: 200 },
    );
  });

  // Feature: compose-screen, Property 2: Character commit appends and re-cases
  it("Property 2: character commit appends and re-cases", () => {
    fc.assert(
      fc.property(stateArb, characterArb, fc.nat(), (state, value, timestamp) => {
        const result = composerReduce(state, { type: "character", value, timestamp });
        expect(result.state.message).toBe(sentenceCase(state.message + value));
        expect(result.state.message.toLowerCase()).toBe((state.message + value).toLowerCase());
        expect(result.state.tape.at(-1)).toEqual({
          kind: "letter",
          letter: value.toUpperCase(),
          timestamp,
        });
        expect(result.state.tape).toHaveLength(state.tape.length + 1);
      }),
      { numRuns: 200 },
    );
  });
});
