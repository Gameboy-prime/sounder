import * as fc from "fast-check";
import { describe, it, expect } from "vitest";
import { composerReduce } from "./composer";
import { inputsArb, run, stateArb } from "./test-helpers";

describe("composer speak", () => {
  // Feature: compose-screen, Property 7: Speaking a non-empty message moves it to the log
  it("Property 7: speaking a non-empty message moves it to the log", () => {
    fc.assert(
      fc.property(stateArb, fc.nat(), fc.nat(), (state, timestamp, spokenAt) => {
        fc.pre(state.message.trim() !== "");
        const result = composerReduce(
          state,
          { type: "command", value: "cmd:speak", timestamp },
          spokenAt,
        );
        const text = state.message.trim();
        expect(result.state.message).toBe("");
        expect(result.state.log).toEqual([...state.log, { text, timestamp, spokenAt }]);
        // The keyed Speak is named on the tape.
        expect(result.state.tape).toEqual([
          ...state.tape,
          { kind: "command", command: "cmd:speak", timestamp },
        ]);
        expect(result.events).toEqual([{ type: "spoken", text }]);
      }),
      { numRuns: 300 },
    );
  });

  // Feature: compose-screen, Property 8: Speaking an empty message changes nothing
  it("Property 8: speaking an empty message changes nothing", () => {
    fc.assert(
      fc.property(stateArb, fc.nat(), fc.boolean(), (state, timestamp, viaMenu) => {
        const empty = { ...state, message: "" };
        const input = viaMenu
          ? ({ type: "menu-command", command: "cmd:speak", timestamp } as const)
          : ({ type: "command", value: "cmd:speak", timestamp } as const);
        const result = composerReduce(empty, input);
        // Keyed, Speak is still named on the tape; from the menu nothing changes at all.
        expect(result.state).toEqual(
          viaMenu
            ? empty
            : {
                ...empty,
                tape: [...empty.tape, { kind: "command", command: "cmd:speak", timestamp }],
              },
        );
        expect(result.events).toEqual([{ type: "nothing-to-say" }]);
      }),
      { numRuns: 200 },
    );
  });

  // Feature: compose-screen, Property 9: The log only ever grows by appending, in request order
  it("Property 9: the log only grows by appending, in request order", () => {
    fc.assert(
      fc.property(inputsArb, (inputs) => {
        const { states, events } = run(inputs);
        for (let i = 1; i < states.length; i++) {
          const before = states[i - 1]?.log ?? [];
          const after = states[i]?.log ?? [];
          expect(after.slice(0, before.length)).toEqual(before);
        }
        const spoken = events.flatMap((event) => (event.type === "spoken" ? [event.text] : []));
        expect(states.at(-1)?.log.map((entry) => entry.text)).toEqual(spoken);
      }),
      { numRuns: 300 },
    );
  });

  // Feature: compose-screen, Property 10: Clear empties the message without touching the log
  it("Property 10: clear empties the message without touching the log", () => {
    fc.assert(
      fc.property(stateArb, fc.nat(), (state, timestamp) => {
        const result = composerReduce(state, {
          type: "menu-command",
          command: "clear-confirmed",
          timestamp,
        });
        expect(result.state.message).toBe("");
        expect(result.state.log).toEqual(state.log);
        expect(result.state.tape).toEqual(state.tape);
      }),
      { numRuns: 200 },
    );
  });
});
