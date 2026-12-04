/**
 * Fakes for the alarm controller and AlarmOverlay tests. Never imported by production code.
 */

import { createSession } from "../../compose";
import type { Session } from "../../compose";
import type {
  DocumentTarget,
  EventTarget_,
  SwitchEvent,
  SwitchId,
  SwitchSource,
} from "../../input";
import { createFakeSpeaker } from "../../speech";
import type { FakeSpeaker } from "../../speech";
import { createFakeSound } from "../../speech/test-helpers";
import type { SoundCalls } from "../../speech/test-helpers";
import { createFakeClock, createFakeHub, createFakeScheduler } from "../shared/test-helpers";
import type { FakeClock, FakeHub, FakeScheduler } from "../shared/test-helpers";
import { createAlarmController } from "./alarm-controller";
import type { AlarmController, AlarmControllerDeps } from "./alarm-controller";

interface Registered {
  readonly type: string;
  readonly listener: (event: unknown) => void;
  readonly capture: boolean;
}

/** An event target that records its listeners with their phase and dispatches by hand. */
interface FakeTarget extends DocumentTarget {
  readonly registered: readonly Registered[];
  /** Calls the capture listeners for `type`, then the bubble ones, as a browser does at the target. */
  dispatch(type: string): void;
  visibilityState: "visible" | "hidden";
}

function createFakeTarget(): FakeTarget {
  let registered: Registered[] = [];
  const target: FakeTarget = {
    visibilityState: "visible",
    get registered() {
      return registered;
    },
    addEventListener(type, listener, options) {
      registered.push({ type, listener, capture: options?.capture === true });
    },
    removeEventListener(type, listener, options) {
      const capture = options?.capture === true;
      registered = registered.filter(
        (r) => !(r.type === type && r.listener === listener && r.capture === capture),
      );
    },
    dispatch(type) {
      const event = { type };
      for (const r of registered.filter((x) => x.type === type && x.capture)) r.listener(event);
      for (const r of registered.filter((x) => x.type === type && !x.capture)) r.listener(event);
    },
  };
  return target;
}

export interface AlarmRig {
  controller: AlarmController;
  deps: AlarmControllerDeps;
  hub: FakeHub;
  clock: FakeClock;
  scheduler: FakeScheduler;
  sound: SoundCalls;
  speaker: FakeSpeaker;
  session: Session;
  windowTarget: FakeTarget & EventTarget_;
  documentTarget: FakeTarget;
  /** Events the screens received through `screenHub`, in order. */
  readonly screenEvents: SwitchEvent[];
  /** The keyboard source's effective long hold in the session. */
  readonly longHoldMs: number;
  down(options?: { source?: SwitchSource; switchId?: SwitchId }): void;
  up(options?: { source?: SwitchSource; switchId?: SwitchId }): void;
  /** Moves the clock forward and runs one frame. */
  advance(ms: number): void;
}

export function createAlarmRig(options?: { speechAvailable?: boolean; start?: boolean }): AlarmRig {
  const hub = createFakeHub();
  const clock = createFakeClock(1000);
  const scheduler = createFakeScheduler();
  const sound = createFakeSound();
  const speaker = createFakeSpeaker({ available: options?.speechAvailable ?? true });
  const session = createSession();
  const windowTarget = createFakeTarget();
  const documentTarget = createFakeTarget();
  const deps: AlarmControllerDeps = {
    hub,
    windowTarget,
    documentTarget,
    clock,
    scheduler,
    sound,
    speaker,
    session,
  };
  const controller = createAlarmController(deps);
  const screenEvents: SwitchEvent[] = [];
  controller.screenHub.subscribe((event) => void screenEvents.push(event));
  if (options?.start ?? true) controller.start();

  function event(
    type: "down" | "up",
    options?: { source?: SwitchSource; switchId?: SwitchId },
  ): SwitchEvent {
    return {
      type,
      switchId: options?.switchId ?? "primary",
      source: options?.source ?? "keyboard",
      timestamp: clock.now(),
    };
  }

  return {
    controller,
    deps,
    hub,
    clock,
    scheduler,
    sound,
    speaker,
    session,
    windowTarget,
    documentTarget,
    screenEvents,
    longHoldMs: session.effective("keyboard").longHoldThresholdMs,
    down: (options) => hub.emit(event("down", options)),
    up: (options) => hub.emit(event("up", options)),
    advance(ms) {
      clock.set(clock.now() + ms);
      scheduler.runFrame();
    },
  };
}
