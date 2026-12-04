import * as fc from "fast-check";
import { describe, it, expect } from "vitest";
import { composerReduce } from "./composer";
import { elementArb, stateArb } from "./test-helpers";

describe("composer events", () => {
  // Feature: compose-screen, Property 11: Alarm and long-hold never change the message
  it("Property 11: alarm and long-hold never change anything", () => {
    fc.assert(
      fc.property(stateArb, fc.nat(), (state, timestamp) => {
        const alarm = composerReduce(state, { type: "command", value: "cmd:alarm", timestamp });
        // The keyed alarm is named on the tape; nothing else changes.
        expect(alarm.state).toEqual({
          ...state,
          tape: [...state.tape, { kind: "command", command: "cmd:alarm", timestamp }],
        });
        expect(alarm.events).toEqual([{ type: "alarm-requested" }]);
        const longHold = composerReduce(state, { type: "long-hold", timestamp });
        expect(longHold.state).toEqual(state);
        expect(longHold.events).toEqual([]);
      }),
      { numRuns: 200 },
    );
  });

  // Feature: compose-screen, Property 12: Rejected sequences are recorded, never applied
  it("Property 12: rejected sequences are recorded and never applied", () => {
    fc.assert(
      fc.property(
        stateArb,
        fc.array(elementArb, { minLength: 1, maxLength: 9 }),
        fc.nat(),
        (state, sequence, timestamp) => {
          const result = composerReduce(state, { type: "rejected", sequence, timestamp });
          expect(result.state.message).toBe(state.message);
          expect(result.state.log).toEqual(state.log);
          expect(result.state.tape).toEqual([
            ...state.tape,
            { kind: "rejected", sequence, timestamp },
          ]);
          expect(result.events).toEqual([]);
        },
      ),
      { numRuns: 200 },
    );
  });
});
