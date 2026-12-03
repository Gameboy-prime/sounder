import * as fc from "fast-check";
import { describe, it, expect } from "vitest";
import { composerReduce, initialComposerState } from "./composer";
import { inputsArb, oracleSentenceCase, run } from "./test-helpers";
import type { ComposerInput } from "./types";

describe("composer invariants", () => {
  // Feature: compose-screen, Property 3: Sentence case is a standing invariant
  it("Property 3: sentence case holds after every step", () => {
    fc.assert(
      fc.property(inputsArb, (inputs) => {
        for (const state of run(inputs).states) {
          expect(state.message).toBe(oracleSentenceCase(state.message));
        }
      }),
      { numRuns: 300 },
    );
  });

  // Feature: compose-screen, Property 4: No leading or doubled space
  it("Property 4: no leading or doubled space after every step", () => {
    fc.assert(
      fc.property(inputsArb, (inputs) => {
        for (const state of run(inputs).states) {
          expect(state.message.startsWith(" ")).toBe(false);
          expect(state.message.includes("  ")).toBe(false);
        }
      }),
      { numRuns: 300 },
    );
  });

  // Feature: compose-screen, Property 13: The Composer never throws and always returns a valid state
  it("Property 13: never throws, log and tape never shrink", () => {
    fc.assert(
      fc.property(inputsArb, (inputs) => {
        const { states } = run(inputs);
        for (let i = 1; i < states.length; i++) {
          const before = states[i - 1];
          const after = states[i];
          expect(after?.log.length).toBeGreaterThanOrEqual(before?.log.length ?? 0);
          expect(after?.tape.length).toBeGreaterThanOrEqual(before?.tape.length ?? 0);
        }
      }),
      { numRuns: 200 },
    );
  });

  it("Property 13: adversarial orderings stay valid", () => {
    const speak: ComposerInput = { type: "command", value: "cmd:speak", timestamp: 1 };
    const deleteWord: ComposerInput = { type: "command", value: "cmd:delete-word", timestamp: 1 };
    const alarm: ComposerInput = { type: "command", value: "cmd:alarm", timestamp: 1 };
    const rejected: ComposerInput = { type: "rejected", sequence: ["dot"], timestamp: 2 };
    const sequences: ComposerInput[][] = [
      [speak],
      [deleteWord, deleteWord, deleteWord],
      [alarm, rejected],
      [speak, speak, { type: "space", timestamp: 0 }, speak],
    ];
    for (const inputs of sequences) {
      let state = initialComposerState();
      for (const input of inputs) state = composerReduce(state, input).state;
      expect(state.message).toBe("");
    }
  });
});
