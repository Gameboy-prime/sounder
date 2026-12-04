/**
 * Model test for the keyer step shared by Compose and Learn: for any events from any source,
 * keying through the session gives what the keyer alone gives with the session's timing, and
 * leaves the session holding the adaptive state the keyer returned.
 */
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { initialKeyerState, keyerReduce } from "../engine";
import type { KeyerEvent, KeyerState, SwitchSource } from "../engine";
import { createSession, keyWithSession } from "./session";

type Step = { source: SwitchSource; type: KeyerEvent["type"]; gap: number };

const stepArb: fc.Arbitrary<Step> = fc.record({
  source: fc.constantFrom<SwitchSource>("keyboard", "pointer", "gamepad", "blink"),
  type: fc.constantFrom<KeyerEvent["type"]>("down", "up", "tick"),
  gap: fc.integer({ min: 0, max: 3000 }),
});

function eventFor(step: Step, timestamp: number): KeyerEvent {
  return step.type === "tick"
    ? { type: "tick", timestamp }
    : { type: step.type, timestamp, switchId: "primary" };
}

describe("keyWithSession", () => {
  it("Feature: code-health, Property 9: matches keyerReduce and stores the adaptive state", () => {
    fc.assert(
      fc.property(fc.array(stepArb, { maxLength: 80 }), (steps) => {
        const session = createSession();
        let keyer: KeyerState = initialKeyerState();
        let timestamp = 1000;
        for (const step of steps) {
          timestamp += step.gap;
          const event = eventFor(step, timestamp);
          const before = session.timing(step.source);
          const expected = keyerReduce(keyer, event, before.config, before.adaptive);
          const result = keyWithSession(session, keyer, event, step.source);
          expect(result.keyer).toEqual(expected.state);
          expect(result.outputs).toEqual(expected.outputs);
          expect(session.timing(step.source).adaptive).toEqual(expected.adaptive);
          keyer = result.keyer;
        }
      }),
      { numRuns: 200 },
    );
  });
});
