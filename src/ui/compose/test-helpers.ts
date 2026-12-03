/**
 * Fakes for controller and component tests. Never imported by production code.
 */

import { createFakeSpeaker } from "../../speech";
import type { FakeSpeaker, SoundService } from "../../speech";
import { createComposeSettingsStore } from "../../state";
import type { Clock, Scheduler, SwitchEvent, SwitchId, SwitchSource } from "../../input";
import { createComposeController } from "./compose-controller";
import type { ComposeController, ComposeHub, WallClock } from "./compose-controller";
import { buildMenuItems, coreMenuItems } from "./menu-registry";
import type { MenuItem } from "./menu-registry";

export function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (key) => data.get(key) ?? null,
    key: (index) => [...data.keys()][index] ?? null,
    removeItem: (key) => void data.delete(key),
    setItem: (key, value) => void data.set(key, value),
  };
}

export interface FakeHub extends ComposeHub {
  emit(event: SwitchEvent): void;
  readonly started: boolean;
  readonly stopCount: number;
  readonly modes: string[];
}

export function createFakeHub(): FakeHub {
  const sinks = new Set<(event: SwitchEvent) => void>();
  const modes: string[] = [];
  let started = false;
  let stopCount = 0;
  return {
    subscribe(sink) {
      sinks.add(sink);
      return () => void sinks.delete(sink);
    },
    start() {
      started = true;
    },
    stop() {
      started = false;
      stopCount++;
    },
    setSwitchingMode(mode) {
      modes.push(mode);
    },
    getFirstSource: () => null,
    emit(event) {
      for (const sink of [...sinks]) sink(event);
    },
    get started() {
      return started;
    },
    get stopCount() {
      return stopCount;
    },
    modes,
  };
}

export interface FakeClock extends Clock {
  set(ms: number): void;
}

export function createFakeClock(start = 0): FakeClock {
  let t = start;
  return { now: () => t, set: (ms) => void (t = ms) };
}

export interface FakeWallClock extends WallClock {
  set(epochMs: number): void;
}

/** A wall clock fixed at 2026-12-03 09:41 UTC unless moved. */
export function createFakeWallClock(start = Date.UTC(2026, 11, 3, 9, 41)): FakeWallClock {
  let t = start;
  return { now: () => t, set: (ms) => void (t = ms) };
}

export interface FakeScheduler extends Scheduler {
  readonly pending: number;
  readonly requested: number;
  runFrame(): void;
}

export function createFakeScheduler(): FakeScheduler {
  let queue: (() => void)[] = [];
  let requested = 0;
  return {
    requestFrame(callback) {
      requested++;
      queue.push(callback);
      return () => {
        queue = queue.filter((c) => c !== callback);
      };
    },
    runFrame() {
      const run = queue;
      queue = [];
      for (const callback of run) callback();
    },
    get pending() {
      return queue.length;
    },
    get requested() {
      return requested;
    },
  };
}

export interface SoundCalls extends SoundService {
  readonly calls: string[];
}

export function createFakeSound(): SoundCalls {
  const calls: string[] = [];
  const record = (name: string) => () => void calls.push(name);
  return {
    calls,
    ensureRunning: record("ensureRunning"),
    setMode: (mode) => void calls.push(`mode:${mode}`),
    startSidetone: record("startSidetone"),
    stopSidetone: record("stopSidetone"),
    playSounderDown: record("sounderDown"),
    playSounderUp: record("sounderUp"),
    playLetterCommitted: record("letter"),
    playRejected: record("rejected"),
    playMenuOpened: record("menuOpened"),
    playItemChosen: record("itemChosen"),
  };
}

export interface Rig {
  controller: ComposeController;
  hub: FakeHub;
  clock: FakeClock;
  wallClock: FakeWallClock;
  scheduler: FakeScheduler;
  speaker: FakeSpeaker;
  sound: SoundCalls;
  settings: ReturnType<typeof createComposeSettingsStore>;
  /** Presses and releases the switch, holding for `holdMs`, then moves the clock to the release. */
  press(holdMs: number, options?: { source?: SwitchSource; switchId?: SwitchId }): void;
  /** Advances the clock and runs frames until nothing is pending (or 500 frames). */
  settle(ms: number): void;
  menuItems: readonly MenuItem[];
}

export function createRig(options?: { menuRegistry?: readonly MenuItem[]; speechAvailable?: boolean }): Rig {
  const hub = createFakeHub();
  const clock = createFakeClock(1000);
  const wallClock = createFakeWallClock();
  const scheduler = createFakeScheduler();
  const speaker = createFakeSpeaker({ available: options?.speechAvailable ?? true });
  const sound = createFakeSound();
  const settings = createComposeSettingsStore(memoryStorage());
  const menuRegistry = options?.menuRegistry ?? coreMenuItems;
  const controller = createComposeController({ hub, clock, wallClock, scheduler, speaker, sound, settings, menuRegistry });
  controller.start();
  return {
    controller,
    hub,
    clock,
    wallClock,
    scheduler,
    speaker,
    sound,
    settings,
    menuItems: buildMenuItems(menuRegistry),
    press(holdMs, opts) {
      const source = opts?.source ?? "keyboard";
      const switchId = opts?.switchId ?? "primary";
      const downAt = clock.now();
      hub.emit({ type: "down", switchId, source, timestamp: downAt });
      clock.set(downAt + holdMs);
      hub.emit({ type: "up", switchId, source, timestamp: downAt + holdMs });
    },
    settle(ms) {
      const target = clock.now() + ms;
      clock.set(target);
      for (let i = 0; i < 500 && scheduler.pending > 0; i++) scheduler.runFrame();
    },
  };
}
