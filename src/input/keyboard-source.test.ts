import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createKeyboardSource, type KeyboardSource } from "./keyboard-source";
import { FakeClock, RecordingSink } from "./test-helpers";
import { defaultKeyboardConfig, type SwitchingMode } from "./types";

/** Dispatches real jsdom keyboard events on `window`. Returns the event so tests can read `defaultPrevented`. */
function key(
  type: "keydown" | "keyup",
  code: string,
  init: { repeat?: boolean; on?: EventTarget } = {},
): KeyboardEvent {
  const event = new KeyboardEvent(type, {
    code,
    repeat: init.repeat ?? false,
    bubbles: true,
    cancelable: true,
  });
  (init.on ?? window).dispatchEvent(event);
  return event;
}

describe("keyboard source (jsdom)", () => {
  let clock: FakeClock;
  let out: RecordingSink;
  let source: KeyboardSource;

  function make(mode: SwitchingMode = "one-switch"): KeyboardSource {
    source = createKeyboardSource(window, clock, out.sink, { mode });
    source.start();
    return source;
  }

  beforeEach(() => {
    clock = new FakeClock();
    out = new RecordingSink();
  });
  afterEach(() => source?.stop());

  it("uses Space as the primary switch by default", () => {
    make();
    clock.time = 10;
    key("keydown", "Space");
    clock.time = 90;
    key("keyup", "Space");
    expect(out.events).toEqual([
      { type: "down", switchId: "primary", source: "keyboard", timestamp: 10 },
      { type: "up", switchId: "primary", source: "keyboard", timestamp: 90 },
    ]);
  });

  it("uses F for dot and J for dash in two-switch mode", () => {
    make("two-switch");
    key("keydown", "KeyF");
    key("keyup", "KeyF");
    key("keydown", "KeyJ");
    key("keyup", "KeyJ");
    expect(out.events.map((e) => `${e.type}:${e.switchId}`)).toEqual([
      "down:dot",
      "up:dot",
      "down:dash",
      "up:dash",
    ]);
  });

  it("ignores Space in two-switch mode and F in one-switch mode", () => {
    make("two-switch");
    expect(key("keydown", "Space").defaultPrevented).toBe(false);
    source.setMode("one-switch");
    expect(key("keydown", "KeyF").defaultPrevented).toBe(false);
    expect(out.events).toEqual([]);
  });

  it("calls preventDefault on its own keys, including repeats and keyups", () => {
    make();
    expect(key("keydown", "Space").defaultPrevented).toBe(true);
    expect(key("keydown", "Space", { repeat: true }).defaultPrevented).toBe(true);
    expect(key("keyup", "Space").defaultPrevented).toBe(true);
  });

  it("does not call preventDefault on other keys", () => {
    make();
    expect(key("keydown", "KeyA").defaultPrevented).toBe(false);
    expect(key("keyup", "KeyA").defaultPrevented).toBe(false);
    expect(out.events).toEqual([]);
  });

  it("ignores auto-repeat", () => {
    make();
    key("keydown", "Space");
    key("keydown", "Space", { repeat: true });
    key("keydown", "Space", { repeat: true });
    key("keyup", "Space");
    expect(out.events.map((e) => e.type)).toEqual(["down", "up"]);
  });

  it("ignores a second key while one is down", () => {
    make("two-switch");
    key("keydown", "KeyF");
    key("keydown", "KeyJ");
    key("keyup", "KeyJ");
    key("keyup", "KeyF");
    expect(out.events.map((e) => `${e.type}:${e.switchId}`)).toEqual(["down:dot", "up:dot"]);
  });

  it.each(["input", "textarea", "select"])("ignores key events whose target is a %s", (tag) => {
    make();
    const el = document.body.appendChild(document.createElement(tag));
    const down = key("keydown", "Space", { on: el });
    const up = key("keyup", "Space", { on: el });
    el.remove();
    expect(down.defaultPrevented).toBe(false);
    expect(up.defaultPrevented).toBe(false);
    expect(out.events).toEqual([]);
  });

  it("ignores key events inside a contenteditable element", () => {
    make();
    const host = document.body.appendChild(document.createElement("div"));
    host.setAttribute("contenteditable", "true");
    const child = host.appendChild(document.createElement("span"));
    const down = key("keydown", "Space", { on: child });
    host.remove();
    expect(down.defaultPrevented).toBe(false);
    expect(out.events).toEqual([]);
  });

  it("releases a press in flight when its keyup arrives in an editable element", () => {
    make();
    clock.time = 5;
    key("keydown", "Space");
    const input = document.body.appendChild(document.createElement("input"));
    clock.time = 90;
    const up = key("keyup", "Space", { on: input });
    input.remove();
    expect(up.defaultPrevented).toBe(false);
    expect(out.events.map((e) => `${e.type}:${e.switchId}@${e.timestamp}`)).toEqual([
      "down:primary@5",
      "up:primary@90",
    ]);
  });

  it("does not start a press from a keydown in an editable element, and ignores its keyup", () => {
    make();
    const input = document.body.appendChild(document.createElement("input"));
    key("keydown", "Space", { on: input });
    key("keyup", "Space", { on: input });
    input.remove();
    expect(out.events).toEqual([]);
  });

  it("drops a keyup of another key in an editable element while a press is in flight", () => {
    make("two-switch");
    key("keydown", "KeyF");
    const input = document.body.appendChild(document.createElement("input"));
    key("keyup", "KeyJ", { on: input });
    expect(out.events.map((e) => e.type)).toEqual(["down"]);
    key("keyup", "KeyF", { on: input });
    input.remove();
    expect(out.events.map((e) => e.type)).toEqual(["down", "up"]);
  });

  it("uses configured keys from the next event with no restart", () => {
    make();
    source.setConfig({ primaryKey: "Enter", dotKey: "KeyD", dashKey: "KeyK" });
    key("keydown", "Space");
    expect(out.events).toEqual([]);
    key("keydown", "Enter");
    key("keyup", "Enter");
    expect(out.events.map((e) => e.type)).toEqual(["down", "up"]);
  });

  it("emits an up for a press in progress before applying new keys", () => {
    make();
    clock.time = 5;
    key("keydown", "Space");
    clock.time = 20;
    source.setConfig({ primaryKey: "Enter", dotKey: "KeyD", dashKey: "KeyK" });
    expect(out.events.map((e) => `${e.type}:${e.timestamp}`)).toEqual(["down:5", "up:20"]);
    key("keyup", "Space");
    expect(out.events).toHaveLength(2);
  });

  it("emits an up when the mode changes mid-press", () => {
    make();
    key("keydown", "Space");
    source.setMode("two-switch");
    expect(out.events.map((e) => `${e.type}:${e.switchId}`)).toEqual([
      "down:primary",
      "up:primary",
    ]);
  });

  it("rejects duplicate keys with a descriptive error and keeps the old keys", () => {
    make();
    expect(() =>
      source.setConfig({ primaryKey: "Space", dotKey: "KeyF", dashKey: "KeyF" }),
    ).toThrow(/must all differ/);
    key("keydown", "Space");
    expect(out.events).toHaveLength(1);
  });

  it("start twice adds listeners once", () => {
    make();
    source.start();
    key("keydown", "Space");
    expect(out.events).toHaveLength(1);
  });

  it("stop removes the listeners", () => {
    make();
    source.stop();
    key("keydown", "Space");
    expect(out.events).toEqual([]);
  });

  it("reset forgets the press without emitting", () => {
    make();
    key("keydown", "Space");
    source.reset();
    key("keyup", "Space");
    expect(out.events.map((e) => e.type)).toEqual(["down"]);
    key("keydown", "Space");
    expect(out.events.map((e) => e.type)).toEqual(["down", "down"]);
  });

  it("exposes default keys", () => {
    expect(defaultKeyboardConfig).toEqual({ primaryKey: "Space", dotKey: "KeyF", dashKey: "KeyJ" });
  });
});
