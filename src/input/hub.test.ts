import { describe, expect, it } from "vitest";
import { createHubRig, fakeEvent, FakeSwitchElement } from "./test-helpers";
import type { SwitchEvent } from "./types";

const summary = (events: readonly SwitchEvent[]) =>
  events.map((e) => `${e.type}:${e.source}:${e.switchId}`);

describe("switch hub", () => {
  it("rejects a second down from another source until the first is released", () => {
    const rig = createHubRig();
    rig.windowTarget.dispatch("keydown", fakeEvent({ code: "Space", repeat: false }));
    rig.windowTarget.dispatch(
      "pointerdown",
      fakeEvent({ target: new FakeSwitchElement(), pointerId: 1, pointerType: "touch", button: 0 }),
    );
    rig.windowTarget.dispatch("pointerup", fakeEvent({ pointerId: 1 }));
    expect(summary(rig.out.events)).toEqual(["down:keyboard:primary"]);
    rig.windowTarget.dispatch("keyup", fakeEvent({ code: "Space" }));
    expect(summary(rig.out.events)).toEqual(["down:keyboard:primary", "up:keyboard:primary"]);
  });

  it("drops an up that does not match the press in flight", () => {
    const rig = createHubRig();
    rig.hub.push({ type: "up", switchId: "primary", source: "keyboard", timestamp: 1 });
    rig.hub.push({ type: "down", switchId: "dot", source: "blink", timestamp: 2 });
    rig.hub.setEnabledSources(new Set(["keyboard", "pointer", "gamepad", "blink"]));
    rig.hub.push({ type: "down", switchId: "dot", source: "blink", timestamp: 2 });
    rig.hub.push({ type: "up", switchId: "dash", source: "blink", timestamp: 3 });
    rig.hub.push({ type: "up", switchId: "dot", source: "keyboard", timestamp: 3 });
    expect(summary(rig.out.events)).toEqual(["down:blink:dot"]);
  });

  it("clamps timestamps so they never decrease", () => {
    const rig = createHubRig({ enabledSources: new Set(["blink"]) });
    rig.hub.push({ type: "down", switchId: "primary", source: "blink", timestamp: 100 });
    rig.hub.push({ type: "up", switchId: "primary", source: "blink", timestamp: 40 });
    expect(rig.out.events.map((e) => e.timestamp)).toEqual([100, 100]);
  });

  it("delivers to the sink synchronously and supports unsubscribe", () => {
    const rig = createHubRig({ enabledSources: new Set(["blink"]) });
    const seen: SwitchEvent[] = [];
    const unsubscribe = rig.hub.subscribe((e) => seen.push(e));
    rig.hub.push({ type: "down", switchId: "primary", source: "blink", timestamp: 1 });
    expect(seen).toHaveLength(1);
    unsubscribe();
    rig.hub.push({ type: "up", switchId: "primary", source: "blink", timestamp: 2 });
    expect(seen).toHaveLength(1);
  });

  it("ends the press on window blur and records the cause", () => {
    const rig = createHubRig();
    rig.apply({ kind: "keydown", code: "Space", repeat: false, dt: 5 });
    rig.apply({ kind: "blur", dt: 10 });
    expect(summary(rig.out.events)).toEqual(["down:keyboard:primary", "up:keyboard:primary"]);
    expect(rig.out.events[1]?.timestamp).toBe(15);
    expect(rig.hub.getReleaseCause()).toBe("window-blur");
  });

  it("ends the press when the tab is hidden, and ignores a change to visible", () => {
    const rig = createHubRig();
    rig.apply({ kind: "keydown", code: "Space", repeat: false, dt: 0 });
    rig.apply({ kind: "visibility", hidden: false, dt: 1 });
    expect(rig.out.events).toHaveLength(1);
    rig.apply({ kind: "visibility", hidden: true, dt: 1 });
    expect(rig.out.events.map((e) => e.type)).toEqual(["down", "up"]);
    expect(rig.hub.getReleaseCause()).toBe("tab-hide");
  });

  it("ends a pointer press on pointercancel and records the cause", () => {
    const rig = createHubRig();
    rig.apply({ kind: "pointerdown", pointerId: 1, dt: 0, button: 0, target: "primary" });
    rig.apply({ kind: "pointercancel", pointerId: 1, dt: 3 });
    expect(summary(rig.out.events)).toEqual(["down:pointer:primary", "up:pointer:primary"]);
    expect(rig.hub.getReleaseCause()).toBe("pointer-cancel");
  });

  it("does not record pointer-cancel for a press held by another source", () => {
    const rig = createHubRig();
    rig.apply({ kind: "keydown", code: "Space", repeat: false, dt: 0 });
    rig.apply({ kind: "pointerdown", pointerId: 1, dt: 0, button: 0, target: "primary" });
    rig.apply({ kind: "pointercancel", pointerId: 1, dt: 1 });
    expect(rig.hub.getReleaseCause()).toBeNull();
    expect(rig.out.events).toHaveLength(1);
  });

  it("emits nothing on blur with no press in flight", () => {
    const rig = createHubRig();
    rig.apply({ kind: "blur", dt: 1 });
    expect(rig.out.events).toEqual([]);
    expect(rig.hub.getReleaseCause()).toBeNull();
  });

  it("drops the physical release that follows a forced up, and a held key's auto-repeat", () => {
    const rig = createHubRig();
    rig.apply({ kind: "keydown", code: "Space", repeat: false, dt: 0 });
    rig.apply({ kind: "blur", dt: 1 });
    rig.apply({ kind: "keydown", code: "Space", repeat: true, dt: 1 });
    rig.apply({ kind: "keyup", code: "Space", dt: 1 });
    expect(rig.out.events.map((e) => e.type)).toEqual(["down", "up"]);
    rig.apply({ kind: "keydown", code: "Space", repeat: false, dt: 1 });
    expect(rig.out.events.map((e) => e.type)).toEqual(["down", "up", "down"]);
  });

  it("remembers the first source, notifies once, and forgets on reset", () => {
    const rig = createHubRig();
    const notified: string[] = [];
    rig.hub.onFirstSource((s) => notified.push(s));
    expect(rig.hub.getFirstSource()).toBeNull();
    rig.apply({ kind: "pointerdown", pointerId: 1, dt: 0, button: 0, target: "primary" });
    rig.apply({ kind: "pointerup", pointerId: 1, dt: 1 });
    rig.apply({ kind: "keydown", code: "Space", repeat: false, dt: 1 });
    expect(rig.hub.getFirstSource()).toBe("pointer");
    expect(notified).toEqual(["pointer"]);
    rig.hub.resetFirstSource();
    expect(rig.hub.getFirstSource()).toBeNull();
  });

  it("enables keyboard, pointer and gamepad by default and tells listeners about changes", () => {
    const rig = createHubRig();
    expect([...rig.hub.getEnabledSources()].sort()).toEqual(["gamepad", "keyboard", "pointer"]);
    const changes: string[][] = [];
    rig.hub.onEnabledChange((s) => changes.push([...s].sort()));
    rig.hub.setEnabledSources(new Set(["pointer"]));
    expect(changes).toEqual([["pointer"]]);
    rig.apply({ kind: "keydown", code: "Space", repeat: false, dt: 1 });
    expect(rig.out.events).toEqual([]);
    expect(rig.windowTarget.listenerCount("keydown")).toBe(0);
  });

  it("ends a press held by a source that is then disabled", () => {
    const rig = createHubRig();
    rig.apply({ kind: "keydown", code: "Space", repeat: false, dt: 0 });
    rig.hub.setEnabledSources(new Set(["pointer"]));
    expect(rig.out.events.map((e) => e.type)).toEqual(["down", "up"]);
  });

  it("starts a source that is enabled later", () => {
    const rig = createHubRig({ enabledSources: new Set(["pointer"]) });
    rig.hub.setEnabledSources(new Set(["pointer", "keyboard"]));
    rig.apply({ kind: "keydown", code: "Space", repeat: false, dt: 0 });
    expect(rig.out.events).toHaveLength(1);
  });

  it("ends a press in flight when the switching mode changes, and uses the new keys", () => {
    const rig = createHubRig();
    rig.apply({ kind: "keydown", code: "Space", repeat: false, dt: 0 });
    rig.hub.setSwitchingMode("two-switch");
    expect(rig.out.events.map((e) => e.type)).toEqual(["down", "up"]);
    rig.apply({ kind: "keydown", code: "KeyF", repeat: false, dt: 0 });
    expect(rig.out.events[2]).toMatchObject({ type: "down", switchId: "dot" });
  });

  it("throws on an invalid config and leaves the old one in place", () => {
    const rig = createHubRig();
    expect(() => rig.hub.setKeyboardConfig({ primaryKey: "A", dotKey: "A", dashKey: "B" })).toThrow(
      /differ/,
    );
    expect(() => rig.hub.setGamepadConfig({ buttons: [-1] })).toThrow(/indices/);
    rig.apply({ kind: "keydown", code: "Space", repeat: false, dt: 0 });
    expect(rig.out.events).toHaveLength(1);
  });

  it("merges a gamepad press into the stream", () => {
    const rig = createHubRig();
    rig.apply({ kind: "gamepad", pressed: [], connected: true, present: true, dt: 0 });
    rig.apply({ kind: "gamepad", pressed: [1], connected: true, present: true, dt: 16 });
    rig.apply({ kind: "gamepad", pressed: [], connected: true, present: true, dt: 16 });
    expect(summary(rig.out.events)).toEqual(["down:gamepad:primary", "up:gamepad:primary"]);
  });

  it("stop flushes the press, removes every listener and cancels the frame callback", () => {
    const rig = createHubRig();
    rig.apply({ kind: "keydown", code: "Space", repeat: false, dt: 0 });
    rig.hub.stop();
    expect(rig.out.events.map((e) => e.type)).toEqual(["down", "up"]);
    expect(rig.windowTarget.listenerCount()).toBe(0);
    expect(rig.documentTarget.listenerCount()).toBe(0);
    expect(rig.gamepadTarget.listenerCount()).toBe(0);
    expect(rig.scheduler.pendingCount).toBe(0);
  });

  it("start twice adds listeners once", () => {
    const rig = createHubRig();
    rig.hub.start();
    expect(rig.windowTarget.listenerCount("blur")).toBe(1);
    expect(rig.windowTarget.listenerCount("keydown")).toBe(1);
  });
});
