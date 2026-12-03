import { describe, expect, it } from "vitest";
import {
  defaultTimingConfig,
  effectiveTiming,
  keyerReduce,
  initialKeyerState,
  resetAdaptive,
} from "../engine";
import type { AdaptiveState } from "../engine";
import { composerReduce, initialComposerState } from "./composer";
import { createSession } from "./session";

/** An adaptive state that differs from the default: a learned unit after a few presses. */
function learnedAdaptive(): AdaptiveState {
  const config = defaultTimingConfig("keyboard");
  let adaptive: AdaptiveState | null = resetAdaptive(config);
  let keyer = initialKeyerState();
  let t = 0;
  // Fast dots and dashes (unit 120 ms), well apart.
  for (const hold of [120, 360, 120, 360, 120, 360, 120, 360, 120, 360, 120, 360, 120, 360]) {
    keyer = keyerReduce(keyer, { type: "down", timestamp: t }, config, adaptive).state;
    const up = keyerReduce(keyer, { type: "up", timestamp: t + hold }, config, adaptive);
    keyer = up.state;
    adaptive = up.adaptive;
    t += hold + 3000;
    const tick = keyerReduce(keyer, { type: "tick", timestamp: t }, config, adaptive);
    keyer = tick.state;
    adaptive = tick.adaptive;
  }
  if (!adaptive) throw new Error("adaptive turned off");
  return adaptive;
}

describe("createSession", () => {
  it("starts with an empty Composer_State, or the one given", () => {
    expect(createSession().getComposer()).toEqual(initialComposerState());
    const given = { message: "Hi", log: [], tape: [] };
    expect(createSession(given).getComposer()).toBe(given);
  });

  it("round-trips the Composer_State", () => {
    const session = createSession();
    const next = composerReduce(session.getComposer(), {
      type: "character",
      value: "H",
      timestamp: 1,
    }).state;
    session.setComposer(next);
    expect(session.getComposer()).toBe(next);
    expect(session.getComposer().message).toBe("H");
  });

  it("creates the default timing for a source on first use and returns the same values after", () => {
    const session = createSession();
    const first = session.timing("pointer");
    expect(first.config).toEqual(defaultTimingConfig("pointer"));
    expect(first.adaptive).toEqual(resetAdaptive(defaultTimingConfig("pointer")));
    expect(session.timing("pointer")).toBe(first);
    // Each source has its own profile.
    expect(session.timing("blink").config).toEqual(defaultTimingConfig("blink"));
    expect(session.timing("blink")).not.toBe(first);
  });

  it("setAdaptive changes the stored adaptive state and the effective timing", () => {
    const session = createSession();
    const config = session.timing("keyboard").config;
    const before = session.effective("keyboard");
    expect(before).toEqual(effectiveTiming(config, resetAdaptive(config)));
    const learned = learnedAdaptive();
    session.setAdaptive("keyboard", learned);
    expect(session.timing("keyboard").adaptive).toBe(learned);
    expect(session.timing("keyboard").config).toBe(config);
    const after = session.effective("keyboard");
    expect(after).toEqual(effectiveTiming(config, learned));
    expect(after.unitMs).not.toBe(before.unitMs);
    // Null turns adaptation off for the source.
    session.setAdaptive("keyboard", null);
    expect(session.effective("keyboard")).toEqual(effectiveTiming(config, null));
    // Other sources are unaffected.
    expect(session.effective("pointer")).toEqual(
      effectiveTiming(
        defaultTimingConfig("pointer"),
        resetAdaptive(defaultTimingConfig("pointer")),
      ),
    );
  });

  it("notifies subscribers when the composer or an adaptive state changes, and not after unsubscribe", () => {
    const session = createSession();
    let calls = 0;
    const off = session.subscribe(() => calls++);
    session.setComposer({ message: "A", log: [], tape: [] });
    expect(calls).toBe(1);
    session.setComposer(session.getComposer());
    expect(calls).toBe(1);
    session.setAdaptive("keyboard", learnedAdaptive());
    expect(calls).toBe(2);
    session.setAdaptive("keyboard", session.timing("keyboard").adaptive);
    expect(calls).toBe(2);
    session.timing("gamepad");
    session.effective("gamepad");
    expect(calls).toBe(2);
    off();
    session.setComposer({ message: "B", log: [], tape: [] });
    expect(calls).toBe(2);
  });
});

describe("Session timing from Settings", () => {
  const slower = { ...defaultTimingConfig("keyboard"), unitMs: 400 };

  it("gives every source the configured timing, including sources first used later", () => {
    const session = createSession();
    session.timing("keyboard");
    session.setTimingConfig(slower);
    expect(session.timing("keyboard").config).toBe(slower);
    expect(session.timing("gamepad").config).toBe(slower);
  });

  it("starts learning again from the new unit for every source", () => {
    const session = createSession();
    session.setAdaptive("keyboard", learnedAdaptive());
    session.setTimingConfig(slower);
    session.resetAdaptiveAll();
    expect(session.timing("keyboard").adaptive).toEqual(resetAdaptive(slower));
  });

  it("puts the learned timing back from a snapshot", () => {
    const session = createSession();
    const learned = learnedAdaptive();
    session.setAdaptive("keyboard", learned);
    const snapshot = session.snapshotAdaptive();
    session.resetAdaptiveAll();
    session.restoreAdaptive(snapshot);
    expect(session.timing("keyboard").adaptive).toBe(learned);
  });

  it("with adaptive timing off, the configured timing is the timing in force", () => {
    const session = createSession();
    session.setAdaptive("keyboard", learnedAdaptive());
    session.setAdaptiveEnabled(false);
    expect(session.timing("keyboard").adaptive).toBeNull();
    expect(session.timing("pointer").adaptive).toBeNull();
    const config = session.timing("keyboard").config;
    expect(session.effective("keyboard")).toEqual(effectiveTiming(config, null));
  });
});
