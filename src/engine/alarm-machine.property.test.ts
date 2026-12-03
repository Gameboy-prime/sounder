/**
 * Property tests for the Alarm_Machine (phrases-and-alarm design, Properties 17 to 21).
 */
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { alarmReduce, initialAlarmState } from "./alarm-machine.js";
import type { AlarmEvent, AlarmOutput, AlarmResult, AlarmState } from "./alarm-machine.js";

// ---------------------------------------------------------------------------
// Generators (design, Testing Strategy)
// ---------------------------------------------------------------------------

type Kind = AlarmEvent["type"];
const ALL_KINDS: readonly Kind[] = ["raise", "down", "up", "tick", "cancel-press", "stop-button"];

const longHoldMs = fc.oneof(
  { weight: 4, arbitrary: fc.integer({ min: 240, max: 24000 }) },
  { weight: 1, arbitrary: fc.constantFrom(0, -1, Number.NaN, Infinity) },
);
const validLongHold = fc.integer({ min: 240, max: 24000 });
const delta = fc.integer({ min: -50, max: 5000 });

interface Step {
  readonly kind: Kind;
  readonly delta: number;
  readonly longHoldMs: number;
  readonly pressInProgress: boolean;
}

const step = (kinds: readonly Kind[]): fc.Arbitrary<Step> =>
  fc.record({ kind: fc.constantFrom(...kinds), delta, longHoldMs, pressInProgress: fc.boolean() });

function toEvent(s: Step, timestamp: number): AlarmEvent {
  switch (s.kind) {
    case "raise":
      return { type: "raise", timestamp, pressInProgress: s.pressInProgress };
    case "down":
      return { type: "down", timestamp, longHoldMs: s.longHoldMs };
    default:
      return { type: s.kind, timestamp };
  }
}

/** Events with timestamps from a running sum of deltas (equal, decreasing or far apart). */
const events = (
  kinds: readonly Kind[] = ALL_KINDS,
  maxLength = 60,
  start = 0,
): fc.Arbitrary<AlarmEvent[]> =>
  fc.array(step(kinds), { maxLength }).map((steps) => {
    let t = start;
    return steps.map((s) => {
      t += s.delta;
      return toEvent(s, t);
    });
  });

function run(
  list: readonly AlarmEvent[],
  start: AlarmState = initialAlarmState,
): { results: AlarmResult[]; state: AlarmState } {
  const results: AlarmResult[] = [];
  let state = start;
  for (const event of list) {
    const r = alarmReduce(state, event);
    results.push(r);
    state = r.state;
  }
  return { results, state };
}

function expectValidState(state: AlarmState): void {
  expect(["idle", "active", "draining"]).toContain(state.kind);
  if (state.kind === "active") {
    expect(["none", "pre-alarm", "live"]).toContain(state.press.kind);
    if (state.press.kind === "live") {
      expect(Number.isFinite(state.press.longHoldMs)).toBe(true);
      expect(state.press.longHoldMs).toBeGreaterThan(0);
    }
  }
}

const isSwitchEvent = (e: AlarmEvent) =>
  e.type === "down" || e.type === "up" || e.type === "cancel-press";
const isRaiseOrStop = (o: AlarmOutput) => o.type === "raised" || o.type === "stopped";

// ---------------------------------------------------------------------------

describe("Alarm_Machine properties", () => {
  // Feature: phrases-and-alarm, Property 17: The Alarm_Machine is total
  it("Property 17: any event sequence gives a valid state, live only with a usable long hold", () => {
    fc.assert(
      fc.property(events(ALL_KINDS, 80), (list) => {
        let state = initialAlarmState;
        for (const event of list) {
          let r: AlarmResult | undefined;
          expect(() => {
            r = alarmReduce(state, event);
          }).not.toThrow();
          if (!r) throw new Error("no result");
          expectValidState(r.state);
          expect(Array.isArray(r.outputs)).toBe(true);
          expect(typeof r.consumed).toBe("boolean");
          state = r.state;
        }
      }),
      { numRuns: 500 },
    );
  });

  // Feature: phrases-and-alarm, Property 18: Idle passes switch events through, and nothing else does
  it("Property 18: idle passes switch events through unchanged; every other state consumes them", () => {
    fc.assert(
      fc.property(events(ALL_KINDS, 80), (list) => {
        let state = initialAlarmState;
        for (const event of list) {
          const r = alarmReduce(state, event);
          if (isSwitchEvent(event)) {
            expect(r.consumed).toBe(state.kind !== "idle");
            if (state.kind === "idle") {
              expect(r.state).toBe(state);
              expect(r.outputs).toEqual([]);
            }
          } else {
            expect(r.consumed).toBe(false);
            if (state.kind === "idle" && event.type !== "raise") {
              expect(r.state).toBe(state);
              expect(r.outputs).toEqual([]);
            }
          }
          state = r.state;
        }
      }),
      { numRuns: 500 },
    );
  });

  // Feature: phrases-and-alarm, Property 19: Raise and stop outputs alternate
  it("Property 19: raised and stopped outputs strictly alternate, starting with raised", () => {
    fc.assert(
      fc.property(events(ALL_KINDS, 100), (list) => {
        let state = initialAlarmState;
        let expectNext: "raised" | "stopped" = "raised";
        for (const event of list) {
          const r = alarmReduce(state, event);
          if (event.type === "raise" && state.kind === "active") {
            expect(r.outputs).toEqual([]);
            expect(r.state).toBe(state);
          }
          const changes = r.outputs.filter(isRaiseOrStop);
          expect(changes.length).toBeLessThanOrEqual(1);
          for (const o of changes) {
            expect(o.type).toBe(expectNext);
            expectNext = expectNext === "raised" ? "stopped" : "raised";
          }
          state = r.state;
        }
      }),
      { numRuns: 500 },
    );
  });

  // Feature: phrases-and-alarm, Property 20: Only a long hold begun during the Alarm stops it from the switch
  it("Property 20: the Alarm stops exactly when a press begun during it reaches its long hold", () => {
    const noStopButton: readonly Kind[] = ["raise", "down", "up", "tick", "cancel-press"];
    fc.assert(
      fc.property(fc.boolean(), events(noStopButton, 80, 1000), (pressInProgress, after) => {
        // Reference model, written independently of the reducer's state shape.
        type ModelPress = { readonly downAt: number; readonly hold: number } | "pre" | null;
        let press: ModelPress = pressInProgress ? "pre" : null;
        let expectedStop: { index: number; by: "tick" | "up" } | null = null;
        for (let i = 0; i < after.length && expectedStop === null; i++) {
          const e = after[i] as AlarmEvent;
          if (e.type === "down") {
            if (press === null && Number.isFinite(e.longHoldMs) && e.longHoldMs > 0) {
              press = { downAt: e.timestamp, hold: e.longHoldMs };
            }
          } else if (e.type === "up" || e.type === "tick") {
            const held =
              press !== null && press !== "pre" && e.timestamp - press.downAt >= press.hold;
            if (held) expectedStop = { index: i, by: e.type };
            else if (e.type === "up") press = null;
          } else if (e.type === "cancel-press") {
            press = null;
          }
        }

        const raised = alarmReduce(initialAlarmState, {
          type: "raise",
          timestamp: 1000,
          pressInProgress,
        });
        let state = raised.state;
        let actualStop: number | null = null;
        for (let i = 0; i < after.length; i++) {
          const r = alarmReduce(state, after[i] as AlarmEvent);
          const stopped = r.outputs.find((o) => o.type === "stopped");
          if (stopped) {
            expect(stopped).toEqual({ type: "stopped", by: "long-hold" });
            actualStop = i;
            expect(r.state.kind).toBe(after[i]?.type === "tick" ? "draining" : "idle");
            break;
          }
          expect(r.state.kind).toBe("active");
          state = r.state;
        }
        expect(actualStop).toBe(expectedStop?.index ?? null);
      }),
      { numRuns: 500 },
    );
  });

  it("Property 20: a pre-alarm press and ticks with no press never stop the Alarm", () => {
    // Feature: phrases-and-alarm, Property 20: Only a long hold begun during the Alarm stops it from the switch
    fc.assert(
      fc.property(
        fc.boolean(),
        fc.array(fc.integer({ min: -50, max: 100000 }), { maxLength: 40 }),
        validLongHold,
        (pre, ticks, hold) => {
          let state = alarmReduce(initialAlarmState, {
            type: "raise",
            timestamp: 0,
            pressInProgress: pre,
          }).state;
          for (const t of ticks) {
            const r = alarmReduce(state, { type: "tick", timestamp: t });
            expect(r.outputs).toEqual([]);
            state = r.state;
          }
          // The pre-alarm press's up (or an unmatched up) ends nothing but the press.
          const r = alarmReduce(state, { type: "up", timestamp: hold * 10 });
          expect(r.outputs).toEqual([]);
          expect(r.state).toEqual({ kind: "active", press: { kind: "none" } });
        },
      ),
      { numRuns: 200 },
    );
  });

  // Feature: phrases-and-alarm, Property 21: The release of a stopping press is swallowed
  it("Property 21: after a stop with a press down, the next up is consumed and the following event is not", () => {
    const keepDraining: readonly Kind[] = ["down", "tick", "stop-button"];
    fc.assert(
      fc.property(
        events(ALL_KINDS, 40),
        fc.boolean(),
        validLongHold,
        fc.integer({ min: 0, max: 5000 }),
        fc.boolean(),
        events(keepDraining, 6),
        fc.constantFrom("down", "up", "cancel-press"),
        (prefix, preferLive, hold, extra, byTick, between, finalKind) => {
          let { state } = run(prefix);
          let t = prefix.length > 0 ? (prefix[prefix.length - 1] as AlarmEvent).timestamp : 0;
          // Bring the machine to an active state with a press down.
          if (state.kind !== "active")
            state = alarmReduce(state, {
              type: "raise",
              timestamp: t,
              pressInProgress: !preferLive || state.kind === "draining",
            }).state;
          if (state.kind === "active" && state.press.kind === "none") {
            state = alarmReduce(state, { type: "down", timestamp: t, longHoldMs: hold }).state;
          }
          if (state.kind !== "active" || state.press.kind === "none")
            throw new Error("setup failed");

          let stop: AlarmResult;
          if (byTick && state.press.kind === "live") {
            t = state.press.downAt + state.press.longHoldMs + extra;
            stop = alarmReduce(state, { type: "tick", timestamp: t });
            expect(stop.outputs).toEqual([{ type: "stopped", by: "long-hold" }]);
          } else {
            t += extra;
            stop = alarmReduce(state, { type: "stop-button", timestamp: t });
            expect(stop.outputs).toEqual([{ type: "stopped", by: "stop-button" }]);
          }
          expect(stop.state).toEqual({ kind: "draining" });

          let draining = stop.state;
          for (const e of between) {
            const r = alarmReduce(draining, { ...e, timestamp: t + e.timestamp });
            expect(r.outputs).toEqual([]);
            expect(r.state.kind).toBe("draining");
            draining = r.state;
          }
          const upResult = alarmReduce(draining, { type: "up", timestamp: t + 1 });
          expect(upResult).toEqual({
            state: { kind: "idle" },
            outputs: [{ type: "up-consumed" }],
            consumed: true,
          });

          const finalEvent: AlarmEvent =
            finalKind === "down"
              ? { type: "down", timestamp: t + 2, longHoldMs: hold }
              : finalKind === "up"
                ? { type: "up", timestamp: t + 2 }
                : { type: "cancel-press", timestamp: t + 2 };
          const after = alarmReduce(upResult.state, finalEvent);
          expect(after.consumed).toBe(false);
          expect(after.state.kind).toBe("idle");
        },
      ),
      { numRuns: 500 },
    );
  });

  it("Property 21: a stop on the up itself consumes that up and is idle at once", () => {
    // Feature: phrases-and-alarm, Property 21: The release of a stopping press is swallowed
    fc.assert(
      fc.property(
        fc.integer({ min: -100000, max: 100000 }),
        validLongHold,
        fc.integer({ min: 0, max: 50000 }),
        (downAt, hold, extra) => {
          let state = alarmReduce(initialAlarmState, {
            type: "raise",
            timestamp: downAt - 1,
            pressInProgress: false,
          }).state;
          state = alarmReduce(state, { type: "down", timestamp: downAt, longHoldMs: hold }).state;
          const r = alarmReduce(state, { type: "up", timestamp: downAt + hold + extra });
          expect(r).toEqual({
            state: { kind: "idle" },
            outputs: [{ type: "stopped", by: "long-hold" }],
            consumed: true,
          });
          const next = alarmReduce(r.state, {
            type: "down",
            timestamp: downAt + hold + extra + 1,
            longHoldMs: hold,
          });
          expect(next.consumed).toBe(false);
        },
      ),
      { numRuns: 300 },
    );
  });
});
