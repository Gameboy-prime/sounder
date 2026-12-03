import { describe, expect, it } from "vitest";
import { alarmHoldElapsed, alarmReduce, initialAlarmState } from "./alarm-machine.js";
import type { AlarmEvent, AlarmResult, AlarmState } from "./alarm-machine.js";

const L = 1680; // the default long hold: 7 units of 240 ms

const raise = (timestamp: number, pressInProgress = false): AlarmEvent => ({
  type: "raise",
  timestamp,
  pressInProgress,
});
const down = (timestamp: number, longHoldMs = L): AlarmEvent => ({
  type: "down",
  timestamp,
  longHoldMs,
});
const up = (timestamp: number): AlarmEvent => ({ type: "up", timestamp });
const tick = (timestamp: number): AlarmEvent => ({ type: "tick", timestamp });
const cancel = (timestamp: number): AlarmEvent => ({ type: "cancel-press", timestamp });
const stopButton = (timestamp: number): AlarmEvent => ({ type: "stop-button", timestamp });

/** Runs the events from `start`, returning every result. */
function run(events: readonly AlarmEvent[], start: AlarmState = initialAlarmState): AlarmResult[] {
  const results: AlarmResult[] = [];
  let state = start;
  for (const event of events) {
    const r = alarmReduce(state, event);
    results.push(r);
    state = r.state;
  }
  return results;
}

const last = (results: AlarmResult[]): AlarmResult => results[results.length - 1] as AlarmResult;
const active = (): AlarmState => alarmReduce(initialAlarmState, raise(0)).state;

describe("Alarm_Machine", () => {
  it("raises from idle with a raised output", () => {
    const r = alarmReduce(initialAlarmState, raise(0));
    expect(r.state).toEqual({ kind: "active", press: { kind: "none" } });
    expect(r.outputs).toEqual([{ type: "raised" }]);
  });

  it("stops with stopped(long-hold) when a press is held to the long hold at a tick", () => {
    const results = run([raise(0), down(100), tick(100 + L - 1), tick(100 + L)]);
    expect(results[2]?.outputs).toEqual([]);
    expect(results[2]?.state.kind).toBe("active");
    expect(last(results).outputs).toEqual([{ type: "stopped", by: "long-hold" }]);
    expect(last(results).state).toEqual({ kind: "draining" });
  });

  it("stays active through taps and holds shorter than the long hold", () => {
    const results = run([
      raise(0),
      down(100),
      up(200),
      down(400),
      up(1100),
      down(1500),
      tick(1500 + L - 1),
      up(1500 + L - 1),
    ]);
    for (const r of results.slice(1)) {
      expect(r.outputs).toEqual([]);
      expect(r.state.kind).toBe("active");
    }
    expect(last(results).state).toEqual({ kind: "active", press: { kind: "none" } });
  });

  it("ignores a pre-alarm press held to 3 × the long hold and consumes its up", () => {
    const results = run([
      raise(0, true),
      tick(L),
      tick(2 * L),
      tick(3 * L),
      down(3 * L),
      up(3 * L + 1),
    ]);
    for (const r of results.slice(1)) {
      expect(r.outputs).toEqual([]);
      expect(r.state.kind).toBe("active");
    }
    expect(results[4]?.consumed).toBe(true);
    expect(last(results).consumed).toBe(true);
    expect(last(results).state).toEqual({ kind: "active", press: { kind: "none" } });
  });

  it("consumes the up after a stopping long hold, and the next down in idle is not consumed", () => {
    const results = run([raise(0), down(10), tick(10 + L), up(10 + L + 300), down(3000)]);
    expect(results[3]).toEqual({
      state: { kind: "idle" },
      outputs: [{ type: "up-consumed" }],
      consumed: true,
    });
    expect(results[4]).toEqual({ state: { kind: "idle" }, outputs: [], consumed: false });
  });

  it("stops on a release past the long hold when no tick arrived, and consumes that up", () => {
    const results = run([raise(0), down(10), up(10 + L + 50)]);
    expect(last(results)).toEqual({
      state: { kind: "idle" },
      outputs: [{ type: "stopped", by: "long-hold" }],
      consumed: true,
    });
  });

  it("gives no output for a second raise while active", () => {
    const state = active();
    const r = alarmReduce(state, raise(5, true));
    expect(r.outputs).toEqual([]);
    expect(r.state).toBe(state);
  });

  it("stop-button with no press goes idle, and with a press goes draining", () => {
    expect(alarmReduce(active(), stopButton(5))).toEqual({
      state: { kind: "idle" },
      outputs: [{ type: "stopped", by: "stop-button" }],
      consumed: false,
    });
    const withPress = run([raise(0), down(10), stopButton(20), up(30)]);
    expect(withPress[2]?.state).toEqual({ kind: "draining" });
    expect(withPress[2]?.outputs).toEqual([{ type: "stopped", by: "stop-button" }]);
    expect(withPress[3]).toEqual({
      state: { kind: "idle" },
      outputs: [{ type: "up-consumed" }],
      consumed: true,
    });
    const withPreAlarm = run([raise(0, true), stopButton(20)]);
    expect(last(withPreAlarm).state).toEqual({ kind: "draining" });
  });

  it("cancel-press during a hold leaves it active and the later up does nothing", () => {
    const results = run([raise(0), down(10), cancel(500), tick(10 + L), up(10 + 2 * L)]);
    expect(results[2]?.state).toEqual({ kind: "active", press: { kind: "none" } });
    expect(results[2]?.consumed).toBe(true);
    for (const r of results.slice(1)) expect(r.outputs).toEqual([]);
    expect(last(results).state).toEqual({ kind: "active", press: { kind: "none" } });
    expect(last(results).consumed).toBe(true);
  });

  it("gives no output and consumes nothing for every event while idle", () => {
    for (const event of [down(0), up(1), tick(2), cancel(3), stopButton(4)]) {
      const r = alarmReduce(initialAlarmState, event);
      expect(r).toEqual({ state: initialAlarmState, outputs: [], consumed: false });
      expect(r.state).toBe(initialAlarmState);
    }
  });

  it("treats a down with an unusable long hold as not live", () => {
    for (const bad of [0, -1, Number.NaN, Infinity]) {
      const results = run([raise(0), down(10, bad), tick(1e9), up(2e9)]);
      for (const r of results.slice(1)) expect(r.outputs).toEqual([]);
      expect(last(results).state).toEqual({ kind: "active", press: { kind: "none" } });
    }
  });

  it("a raise while draining makes the still-down press pre-alarm", () => {
    const results = run([
      raise(0),
      down(10),
      tick(10 + L),
      raise(2000),
      tick(10 + 3 * L),
      up(10 + 3 * L),
    ]);
    expect(results[3]?.outputs).toEqual([{ type: "raised" }]);
    expect(results[3]?.state).toEqual({ kind: "active", press: { kind: "pre-alarm" } });
    expect(results[4]?.outputs).toEqual([]);
    expect(last(results).state).toEqual({ kind: "active", press: { kind: "none" } });
  });

  it("reports the hold elapsed only for a live press", () => {
    expect(alarmHoldElapsed(initialAlarmState, 100)).toBeNull();
    expect(alarmHoldElapsed(active(), 100)).toBeNull();
    const held = run([raise(0), down(40)]);
    expect(alarmHoldElapsed(last(held).state, 140)).toBe(100);
    expect(alarmHoldElapsed(last(run([raise(0, true)])).state, 140)).toBeNull();
  });
});
