import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPointerSource, switchTargetProps, type PointerSource } from "./pointer-source";
import { FakeClock, RecordingSink } from "./test-helpers";

function pointer(
  type: string,
  on: Element,
  init: { pointerId?: number; pointerType?: string; button?: number } = {},
): Event {
  const event = new PointerEvent(type, {
    pointerId: init.pointerId ?? 1,
    pointerType: init.pointerType ?? "touch",
    button: init.button ?? 0,
    bubbles: true,
    cancelable: true,
  });
  on.dispatchEvent(event);
  return event;
}

function plain(type: string, on: Element): Event {
  const event = new Event(type, { bubbles: true, cancelable: true });
  on.dispatchEvent(event);
  return event;
}

describe("pointer source (jsdom)", () => {
  let clock: FakeClock;
  let out: RecordingSink;
  let source: PointerSource;
  let key: HTMLElement;
  let capture: ReturnType<typeof vi.fn>;
  let onCancel: ReturnType<typeof vi.fn<() => void>>;

  function mark(el: HTMLElement, id?: string): HTMLElement {
    el.setAttribute("data-switch-target", "true");
    if (id) el.setAttribute("data-switch-id", id);
    return el;
  }

  beforeEach(() => {
    clock = new FakeClock();
    out = new RecordingSink();
    onCancel = vi.fn<() => void>();
    source = createPointerSource(window, clock, out.sink, { onPointerCancel: onCancel });
    source.start();
    key = mark(document.body.appendChild(document.createElement("div")));
    capture = vi.fn();
    key.setPointerCapture = capture as unknown as typeof key.setPointerCapture;
  });
  afterEach(() => {
    source.stop();
    document.body.innerHTML = "";
  });

  it("emits down and up with the clock time and captures the pointer", () => {
    clock.time = 7;
    const down = pointer("pointerdown", key, { pointerId: 4 });
    clock.time = 70;
    pointer("pointerup", key, { pointerId: 4 });
    expect(out.events).toEqual([
      { type: "down", switchId: "primary", source: "pointer", timestamp: 7 },
      { type: "up", switchId: "primary", source: "pointer", timestamp: 70 },
    ]);
    expect(capture).toHaveBeenCalledWith(4);
    expect(down.defaultPrevented).toBe(true);
  });

  it("accepts mouse, touch and pen", () => {
    for (const pointerType of ["mouse", "touch", "pen"]) {
      pointer("pointerdown", key, { pointerType });
      pointer("pointerup", key, { pointerType });
    }
    expect(out.events).toHaveLength(6);
  });

  it("ignores a mouse button other than 0", () => {
    pointer("pointerdown", key, { pointerType: "mouse", button: 2 });
    expect(out.events).toEqual([]);
    expect(capture).not.toHaveBeenCalled();
  });

  it("ends the press on pointercancel and reports the cancel", () => {
    pointer("pointerdown", key);
    pointer("pointercancel", key);
    expect(out.events.map((e) => e.type)).toEqual(["down", "up"]);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("ends the press on lostpointercapture, and ignores the one that follows a normal pointerup", () => {
    pointer("pointerdown", key);
    pointer("lostpointercapture", key);
    expect(out.events.map((e) => e.type)).toEqual(["down", "up"]);
    pointer("pointerdown", key);
    pointer("pointerup", key);
    pointer("lostpointercapture", key);
    expect(out.events.map((e) => e.type)).toEqual(["down", "up", "down", "up"]);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("suppresses contextmenu, selectstart and dragstart on a switch target only", () => {
    const other = document.body.appendChild(document.createElement("div"));
    for (const type of ["contextmenu", "selectstart", "dragstart"]) {
      expect(plain(type, key).defaultPrevented).toBe(true);
      expect(plain(type, other).defaultPrevented).toBe(false);
    }
    expect(out.events).toEqual([]);
  });

  it("ignores a second pointer while one is down", () => {
    pointer("pointerdown", key, { pointerId: 1 });
    pointer("pointerdown", key, { pointerId: 2 });
    pointer("pointerup", key, { pointerId: 2 });
    expect(out.events.map((e) => e.type)).toEqual(["down"]);
    pointer("pointerup", key, { pointerId: 1 });
    expect(out.events.map((e) => e.type)).toEqual(["down", "up"]);
    expect(capture).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["dot", "dot"],
    ["dash", "dash"],
    ["other", "primary"],
    [undefined, "primary"],
  ])("maps data-switch-id %s to %s", (attr, expected) => {
    const el = mark(document.body.appendChild(document.createElement("div")), attr);
    el.setPointerCapture = vi.fn() as unknown as typeof el.setPointerCapture;
    pointer("pointerdown", el);
    pointer("pointerup", el);
    expect(out.events.map((e) => e.switchId)).toEqual([expected, expected]);
  });

  it("finds the switch target from a child element", () => {
    const child = key.appendChild(document.createElement("span"));
    pointer("pointerdown", child);
    expect(out.events).toHaveLength(1);
    expect(capture).toHaveBeenCalledTimes(1);
  });

  it("ignores events outside a switch target", () => {
    const other = document.body.appendChild(document.createElement("button"));
    const down = pointer("pointerdown", other);
    pointer("pointerup", other);
    expect(out.events).toEqual([]);
    expect(down.defaultPrevented).toBe(false);
  });

  it("carries on when setPointerCapture throws", () => {
    capture.mockImplementation(() => {
      throw new Error("no capture");
    });
    pointer("pointerdown", key);
    pointer("pointerup", key);
    expect(out.events.map((e) => e.type)).toEqual(["down", "up"]);
  });

  it("stop removes the listeners", () => {
    source.stop();
    pointer("pointerdown", key);
    expect(out.events).toEqual([]);
  });

  it("start twice adds listeners once", () => {
    source.start();
    pointer("pointerdown", key);
    expect(out.events).toHaveLength(1);
  });

  it("switchTargetProps marks an element", () => {
    expect(switchTargetProps()).toEqual({
      "data-switch-target": "true",
      style: { touchAction: "none", userSelect: "none" },
    });
    expect(switchTargetProps("dash")["data-switch-id"]).toBe("dash");
  });
});
