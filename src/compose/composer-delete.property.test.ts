import * as fc from "fast-check";
import { describe, it, expect } from "vitest";
import { composerReduce } from "./composer";
import { characterArb, stateArb } from "./test-helpers";

describe("composer delete", () => {
  // Feature: compose-screen, Property 5: Delete undoes append
  it("Property 5: delete after append restores the message", () => {
    fc.assert(
      fc.property(stateArb, characterArb, fc.nat(), (state, value, timestamp) => {
        const appended = composerReduce(state, { type: "character", value, timestamp }).state;
        const deleted = composerReduce(appended, {
          type: "command",
          value: "cmd:delete-char",
          timestamp,
        }).state;
        expect(deleted.message).toBe(state.message);
        expect(deleted.log).toEqual(state.log);
        // The menu item takes the same path as the keyed code.
        const viaMenu = composerReduce(appended, {
          type: "menu-command",
          command: "cmd:delete-char",
          timestamp,
        }).state;
        expect(viaMenu.message).toBe(state.message);
      }),
      { numRuns: 300 },
    );
  });

  // Feature: compose-screen, Property 6: Delete word removes the trailing word and its spaces
  it("Property 6: delete word removes the last word and the spaces after it", () => {
    fc.assert(
      fc.property(stateArb, (state) => {
        fc.pre(/[^ ]/.test(state.message));
        const result = composerReduce(state, {
          type: "command",
          value: "cmd:delete-word",
          timestamp: 0,
        }).state;
        const expected = state.message.replace(/[^ ]+ *$/, "");
        expect(result.message).toBe(expected);
        expect(state.message.startsWith(result.message)).toBe(true);
        expect(result.message.startsWith(" ")).toBe(false);
        expect(result.message.includes("  ")).toBe(false);
        // What remains is either empty or ends in the space that separated it from the removed word.
        expect(result.message === "" || result.message.endsWith(" ")).toBe(true);
      }),
      { numRuns: 300 },
    );
  });
});
