import { beforeEach, describe, expect, it } from "vitest";
import { createGamepadSource, type GamepadSource } from "./gamepad-source";
import {
  FakeClock,
  FakeEventTarget,
  FakeGamepadProvider,
  FakeScheduler,
  RecordingSink,
} from "./test-helpers";
import { defaultGamepadConfig, type GamepadConfig, type SwitchingMode } from "./types";

describe("gamepad source", () => {
  let clock: FakeClock;
  let scheduler: FakeScheduler;
  let pads: FakeGamepadProvider;
  let events: FakeEventTarget;
  let out: RecordingSink;
  let source: GamepadSource;

  function make(options?: { mode?: SwitchingMode; config?: GamepadConfig }): void {
    source = createGamepadSource(events, scheduler, clock, pads.provider, out.sink, options);
    source.start();
  }

  /** One frame at time `t`. */
  function frame(t = clock.time): void {
    clock.time = t;
    scheduler.tick();
  }

  const summary = () => out.events.map((e) => `${e.type}:${e.switchId}`);

  beforeEach(() => {
    clock = new FakeClock();
    scheduler = new FakeScheduler();
    pads = new FakeGamepadProvider();
    events = new FakeEventTarget();
    out = new RecordingSink();
  });

  it("treats any button as the switch by default", () => {
    pads.set(0, []);
    make();
    frame(0);
    pads.set(0, [2]);
    frame(16);
    pads.set(0, []);
    frame(100);
    expect(out.events).toEqual([
      { type: "down", switchId: "primary", source: "gamepad", timestamp: 16 },
      { type: "up", switchId: "primary", source: "gamepad", timestamp: 100 },
    ]);
  });

  it("registers one frame callback at a time and re-registers after each frame", () => {
    make();
    expect(scheduler.pendingCount).toBe(1);
    frame();
    expect(scheduler.pendingCount).toBe(1);
  });

  it("start twice registers one chain", () => {
    make();
    source.start();
    expect(scheduler.pendingCount).toBe(1);
  });

  it("registers no frame callback after stop and removes its listeners", () => {
    make();
    source.stop();
    expect(scheduler.pendingCount).toBe(0);
    expect(events.listenerCount()).toBe(0);
    frame();
    expect(out.events).toEqual([]);
  });

  it("uses only configured buttons", () => {
    pads.set(0, []);
    make({ config: { buttons: [1] } });
    frame();
    pads.set(0, [0]);
    frame();
    expect(out.events).toEqual([]);
    pads.set(0, [1]);
    frame();
    expect(summary()).toEqual(["down:primary"]);
  });

  it("maps dot and dash button lists in two-switch mode", () => {
    pads.set(0, []);
    make({ mode: "two-switch", config: { dotButtons: [0], dashButtons: [1] } });
    frame();
    pads.set(0, [0]);
    frame();
    pads.set(0, []);
    frame();
    pads.set(0, [1]);
    frame();
    pads.set(0, [1, 3]);
    frame();
    expect(summary()).toEqual(["down:dot", "up:dot", "down:dash"]);
  });

  it("maps button 0 to dot and button 1 to dash in two-switch mode with no config", () => {
    pads.set(0, []);
    make({ mode: "two-switch" });
    frame();
    pads.set(0, [0]);
    frame();
    pads.set(0, []);
    frame();
    pads.set(0, [1]);
    frame();
    pads.set(0, []);
    frame();
    pads.set(0, [2]);
    frame();
    expect(summary()).toEqual(["down:dot", "up:dot", "down:dash", "up:dash"]);
  });

  it("falls back to A and B for a list the config leaves out, and honours an explicit empty list", () => {
    pads.set(0, []);
    make({ mode: "two-switch", config: { dotButtons: [3] } });
    frame();
    pads.set(0, [3]);
    frame();
    pads.set(0, []);
    frame();
    pads.set(0, [0]);
    frame();
    pads.set(0, []);
    frame();
    pads.set(0, [1]);
    frame();
    expect(summary()).toEqual(["down:dot", "up:dot", "down:dash"]);

    source.setConfig({ dotButtons: [], dashButtons: [] });
    pads.set(0, []);
    frame();
    pads.set(0, [0, 1]);
    frame();
    expect(summary()).toEqual(["down:dot", "up:dot", "down:dash", "up:dash"]);
  });

  it("keeps any button as the switch in one-switch mode with the default config", () => {
    pads.set(0, []);
    make({ config: defaultGamepadConfig });
    frame();
    pads.set(0, [3]);
    frame();
    expect(summary()).toEqual(["down:primary"]);
  });

  it("ignores other buttons that go down mid-press and ends only when the first is released", () => {
    pads.set(0, []);
    make();
    frame();
    pads.set(0, [0]);
    frame();
    pads.set(0, [0, 1]);
    frame();
    pads.set(0, [1]);
    frame();
    expect(summary()).toEqual(["down:primary", "up:primary"]);
    pads.set(0, []);
    frame();
    expect(out.events).toHaveLength(2);
  });

  it("does not fire for a button already held when the gamepad connects", () => {
    make();
    frame();
    pads.set(0, [0]);
    events.dispatch("gamepadconnected", {});
    frame();
    frame();
    expect(out.events).toEqual([]);
    pads.set(0, []);
    frame();
    pads.set(0, [0]);
    frame();
    expect(summary()).toEqual(["down:primary"]);
  });

  it("ends the press when the holding gamepad disconnects mid-press", () => {
    pads.set(0, []);
    make();
    frame();
    pads.set(0, [0]);
    frame();
    pads.remove(0);
    events.dispatch("gamepaddisconnected", {});
    frame();
    expect(summary()).toEqual(["down:primary", "up:primary"]);
    expect(scheduler.pendingCount).toBe(1);
  });

  it("treats connected: false as disconnected", () => {
    pads.set(0, []);
    make();
    frame();
    pads.set(0, [0]);
    frame();
    pads.set(0, [0], 4, false);
    frame();
    expect(summary()).toEqual(["down:primary", "up:primary"]);
  });

  it("keeps polling when the provider throws", () => {
    pads.set(0, []);
    make();
    frame();
    pads.throws = true;
    frame();
    expect(scheduler.pendingCount).toBe(1);
    pads.throws = false;
    pads.set(0, [0]);
    frame();
    frame();
    // The gamepad was absent for a frame, so it is a new connection with a held button.
    expect(out.events).toEqual([]);
    pads.set(0, []);
    frame();
    pads.set(0, [0]);
    frame();
    expect(summary()).toEqual(["down:primary"]);
  });

  it("a provider throw during a press ends it", () => {
    pads.set(0, []);
    make();
    frame();
    pads.set(0, [0]);
    frame();
    pads.throws = true;
    frame();
    expect(summary()).toEqual(["down:primary", "up:primary"]);
  });

  it("reset drops the press without an up and needs a fresh press", () => {
    pads.set(0, []);
    make();
    frame();
    pads.set(0, [0]);
    frame();
    source.reset();
    frame();
    expect(summary()).toEqual(["down:primary"]);
    pads.set(0, []);
    frame();
    pads.set(0, [0]);
    frame();
    expect(summary()).toEqual(["down:primary", "down:primary"]);
  });
});
