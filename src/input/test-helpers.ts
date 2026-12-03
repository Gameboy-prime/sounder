/**
 * Fakes and fast-check generators for the input layer's tests.
 * Imported only by tests; not exported from `index.ts`.
 */
import fc from "fast-check";
import { createSwitchHub, type SwitchHub } from "./hub";
import type {
  Clock,
  DocumentTarget,
  EventTarget_,
  GamepadProvider,
  GamepadSnapshot,
  Scheduler,
  Sink,
  SwitchEvent,
  SwitchSource,
} from "./types";

export class FakeClock implements Clock {
  time = 0;
  now(): number {
    return this.time;
  }
}

type Listener = (event: unknown) => void;

export class FakeEventTarget implements EventTarget_ {
  private readonly listeners = new Map<string, Set<Listener>>();

  addEventListener(type: string, listener: Listener): void {
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set();
      this.listeners.set(type, set);
    }
    set.add(listener);
  }

  removeEventListener(type: string, listener: Listener): void {
    this.listeners.get(type)?.delete(listener);
  }

  dispatch(type: string, event: unknown): void {
    for (const listener of [...(this.listeners.get(type) ?? [])]) {
      listener(event);
    }
  }

  listenerCount(type?: string): number {
    if (type !== undefined) return this.listeners.get(type)?.size ?? 0;
    let total = 0;
    for (const set of this.listeners.values()) total += set.size;
    return total;
  }
}

export class FakeDocumentTarget extends FakeEventTarget implements DocumentTarget {
  visibilityState: "visible" | "hidden" = "visible";
}

export class FakeScheduler implements Scheduler {
  private pending = new Map<number, () => void>();
  private nextId = 1;

  requestFrame(callback: () => void): () => void {
    const id = this.nextId++;
    this.pending.set(id, callback);
    return () => {
      this.pending.delete(id);
    };
  }

  get pendingCount(): number {
    return this.pending.size;
  }

  /** Runs every callback registered before this call, as one frame. */
  tick(): void {
    const batch = [...this.pending.values()];
    this.pending.clear();
    for (const callback of batch) callback();
  }
}

export class FakeGamepadProvider {
  snapshots: GamepadSnapshot[] = [];
  throws = false;

  readonly provider: GamepadProvider = () => {
    if (this.throws) throw new Error("gamepad provider failure");
    return this.snapshots.map((s) => ({ ...s, buttons: [...s.buttons] }));
  };

  /** Replaces the gamepad at `index` with one holding exactly `pressed` buttons down, out of `count`. */
  set(index: number, pressed: readonly number[], count = 4, connected = true): void {
    const snapshot: GamepadSnapshot = {
      index,
      connected,
      buttons: Array.from({ length: count }, (_, i) => ({ pressed: pressed.includes(i) })),
    };
    this.snapshots = [...this.snapshots.filter((s) => s.index !== index), snapshot].sort(
      (a, b) => a.index - b.index,
    );
  }

  remove(index: number): void {
    this.snapshots = this.snapshots.filter((s) => s.index !== index);
  }
}

export class RecordingSink {
  readonly events: SwitchEvent[] = [];
  readonly sink: Sink = (event) => {
    this.events.push(event);
  };
}

/** A minimal element for pointer tests: `closest` and `getAttribute` over a flat target. */
export class FakeSwitchElement {
  captured: number[] = [];
  throwOnCapture = false;
  constructor(
    private readonly attributes: Record<string, string> = { "data-switch-target": "true" },
  ) {}

  closest(selector: string): FakeSwitchElement | null {
    if (selector === "[data-switch-target]") {
      return "data-switch-target" in this.attributes ? this : null;
    }
    return null;
  }

  getAttribute(name: string): string | null {
    return this.attributes[name] ?? null;
  }

  setPointerCapture(pointerId: number): void {
    if (this.throwOnCapture) throw new Error("capture failed");
    this.captured.push(pointerId);
  }
}

/** A recorded `preventDefault` call counter for plain-object events. */
export interface FakeEvent {
  [key: string]: unknown;
  defaultPrevented: boolean;
  preventDefault(): void;
}

export function fakeEvent(fields: Record<string, unknown>): FakeEvent {
  const event: FakeEvent = {
    ...fields,
    defaultPrevented: false,
    preventDefault() {
      event.defaultPrevented = true;
    },
  };
  return event;
}

// ---------------------------------------------------------------------------
// Raw-event streams for the hub property tests
// ---------------------------------------------------------------------------

export const GENERATED_KEYS = ["Space", "KeyF", "KeyJ", "KeyA"] as const;

export type RawEvent =
  | { kind: "keydown"; code: string; repeat: boolean; dt: number }
  | { kind: "keyup"; code: string; dt: number }
  | {
      kind: "pointerdown";
      pointerId: number;
      dt: number;
      button: number;
      target: "dot" | "dash" | "primary" | "none";
    }
  | { kind: "pointerup"; pointerId: number; dt: number }
  | { kind: "pointercancel"; pointerId: number; dt: number }
  | { kind: "lostpointercapture"; pointerId: number; dt: number }
  | { kind: "gamepad"; pressed: number[]; connected: boolean; present: boolean; dt: number }
  | { kind: "blur"; dt: number }
  | { kind: "visibility"; hidden: boolean; dt: number };

const dtArb = fc.integer({ min: 0, max: 50 });

export const rawEventArb: fc.Arbitrary<RawEvent> = fc.oneof(
  fc.record({
    kind: fc.constant("keydown" as const),
    code: fc.constantFrom(...GENERATED_KEYS),
    repeat: fc.boolean(),
    dt: dtArb,
  }),
  fc.record({
    kind: fc.constant("keyup" as const),
    code: fc.constantFrom(...GENERATED_KEYS),
    dt: dtArb,
  }),
  fc.record({
    kind: fc.constant("pointerdown" as const),
    pointerId: fc.integer({ min: 1, max: 3 }),
    dt: dtArb,
    button: fc.constantFrom(0, 0, 0, 2),
    target: fc.constantFrom("dot" as const, "dash" as const, "primary" as const, "none" as const),
  }),
  fc.record({
    kind: fc.constant("pointerup" as const),
    pointerId: fc.integer({ min: 1, max: 3 }),
    dt: dtArb,
  }),
  fc.record({
    kind: fc.constant("pointercancel" as const),
    pointerId: fc.integer({ min: 1, max: 3 }),
    dt: dtArb,
  }),
  fc.record({
    kind: fc.constant("lostpointercapture" as const),
    pointerId: fc.integer({ min: 1, max: 3 }),
    dt: dtArb,
  }),
  fc.record({
    kind: fc.constant("gamepad" as const),
    pressed: fc.uniqueArray(fc.integer({ min: 0, max: 3 }), { maxLength: 4 }),
    connected: fc.boolean(),
    present: fc.boolean(),
    dt: dtArb,
  }),
  fc.record({ kind: fc.constant("blur" as const), dt: dtArb }),
  fc.record({ kind: fc.constant("visibility" as const), hidden: fc.boolean(), dt: dtArb }),
);

export const rawStreamArb: fc.Arbitrary<RawEvent[]> = fc.array(rawEventArb, { maxLength: 60 });

// ---------------------------------------------------------------------------
// A hub wired to fakes, driven by RawEvents
// ---------------------------------------------------------------------------

export interface HubRig {
  hub: SwitchHub;
  clock: FakeClock;
  windowTarget: FakeEventTarget;
  documentTarget: FakeDocumentTarget;
  gamepadTarget: FakeEventTarget;
  scheduler: FakeScheduler;
  pads: FakeGamepadProvider;
  out: RecordingSink;
  /** Moves the clock by `event.dt`, then delivers the raw event to the fakes. */
  apply(event: RawEvent): void;
}

export function createHubRig(options?: { enabledSources?: ReadonlySet<SwitchSource> }): HubRig {
  const clock = new FakeClock();
  const windowTarget = new FakeEventTarget();
  const documentTarget = new FakeDocumentTarget();
  const gamepadTarget = new FakeEventTarget();
  const scheduler = new FakeScheduler();
  const pads = new FakeGamepadProvider();
  const out = new RecordingSink();
  const elements = {
    dot: new FakeSwitchElement({ "data-switch-target": "true", "data-switch-id": "dot" }),
    dash: new FakeSwitchElement({ "data-switch-target": "true", "data-switch-id": "dash" }),
    primary: new FakeSwitchElement({ "data-switch-target": "true" }),
    none: new FakeSwitchElement({}),
  };
  const hub = createSwitchHub(
    {
      windowTarget,
      documentTarget,
      gamepadEventTarget: gamepadTarget,
      clock,
      scheduler,
      gamepadProvider: pads.provider,
    },
    options,
  );
  hub.subscribe(out.sink);
  hub.start();
  let padPresent = false;

  function apply(event: RawEvent): void {
    clock.time += event.dt;
    switch (event.kind) {
      case "keydown":
        windowTarget.dispatch(
          "keydown",
          fakeEvent({ code: event.code, repeat: event.repeat, target: { tagName: "BODY" } }),
        );
        break;
      case "keyup":
        windowTarget.dispatch(
          "keyup",
          fakeEvent({ code: event.code, target: { tagName: "BODY" } }),
        );
        break;
      case "pointerdown":
        windowTarget.dispatch(
          "pointerdown",
          fakeEvent({
            target: elements[event.target],
            pointerId: event.pointerId,
            pointerType: event.button === 0 ? "touch" : "mouse",
            button: event.button,
          }),
        );
        break;
      case "pointerup":
      case "pointercancel":
      case "lostpointercapture":
        windowTarget.dispatch(
          event.kind,
          fakeEvent({ target: elements.primary, pointerId: event.pointerId }),
        );
        break;
      case "gamepad": {
        if (event.present) pads.set(0, event.pressed, 4, event.connected);
        else pads.remove(0);
        if (event.present !== padPresent) {
          padPresent = event.present;
          gamepadTarget.dispatch(event.present ? "gamepadconnected" : "gamepaddisconnected", {});
        }
        scheduler.tick();
        break;
      }
      case "blur":
        windowTarget.dispatch("blur", {});
        break;
      case "visibility":
        documentTarget.visibilityState = event.hidden ? "hidden" : "visible";
        documentTarget.dispatch("visibilitychange", {});
        break;
    }
  }

  return { hub, clock, windowTarget, documentTarget, gamepadTarget, scheduler, pads, out, apply };
}
