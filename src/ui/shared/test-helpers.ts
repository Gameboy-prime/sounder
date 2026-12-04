/**
 * Fakes shared by the tests of every switch screen: a hub to press the switch on, clocks and a
 * scheduler for virtual time. Never imported by production code.
 */

import type { Clock, Scheduler, SwitchEvent } from "../../input";
import { createVocabularyRules } from "../../compose";
import { createFakeSound } from "../../speech/test-helpers";
import type { SoundCalls } from "../../speech/test-helpers";
import { createVocabularyStore } from "../../state";
import type { VocabularyStore } from "../../state";
import { memoryStorage } from "../../state/test-helpers";
import type { ComposeHub } from "./screen-hub";
import type { WallClock } from "./wall-clock";

/** The vocabulary store as the app builds it, on memory storage unless given one. */
export function createTestVocabularyStore(
  storage: Storage | null = memoryStorage(),
): VocabularyStore {
  return createVocabularyStore(createVocabularyRules(), storage);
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

/** The fake hub with the ScreenHub's `onInterrupt`, and a way to fire it. */
export interface FakeScreenHub extends FakeHub {
  onInterrupt(listener: () => void): () => void;
  interrupt(): void;
}

export function createFakeScreenHub(): FakeScreenHub {
  const base = createFakeHub();
  const interrupts = new Set<() => void>();
  return Object.assign(base, {
    onInterrupt(listener: () => void) {
      interrupts.add(listener);
      return () => void interrupts.delete(listener);
    },
    interrupt() {
      for (const listener of [...interrupts]) listener();
    },
  });
}

export interface FakeClock extends Clock {
  set(ms: number): void;
}

export function createFakeClock(start = 0): FakeClock {
  let time = start;
  return { now: () => time, set: (ms) => void (time = ms) };
}

export interface FakeWallClock extends WallClock {
  set(epochMs: number): void;
}

/** A wall clock fixed at 2026-12-03 09:41 UTC unless moved. */
export function createFakeWallClock(start = Date.UTC(2026, 11, 3, 9, 41)): FakeWallClock {
  let time = start;
  return { now: () => time, set: (ms) => void (time = ms) };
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
        queue = queue.filter((queued) => queued !== callback);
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

/** The pieces every press-driven connector test needs, and ways to press the switch. */
export interface PressRig {
  readonly hub: FakeScreenHub;
  readonly clock: FakeClock;
  readonly scheduler: FakeScheduler;
  readonly sound: SoundCalls;
  down(): void;
  /** The switch goes up after `holdMs` of fake time, then the clock moves a little on. */
  up(holdMs: number): void;
  press(holdMs: number): void;
}

export function createPressRig(startMs = 1000): PressRig {
  const hub = createFakeScreenHub();
  const clock = createFakeClock(startMs);
  const scheduler = createFakeScheduler();
  const sound = createFakeSound();
  let downAt = startMs;
  const rig: PressRig = {
    hub,
    clock,
    scheduler,
    sound,
    down() {
      downAt = clock.now();
      hub.emit({ type: "down", switchId: "primary", source: "keyboard", timestamp: downAt });
    },
    up(holdMs) {
      clock.set(downAt + holdMs);
      hub.emit({
        type: "up",
        switchId: "primary",
        source: "keyboard",
        timestamp: downAt + holdMs,
      });
      clock.set(downAt + holdMs + 300);
    },
    press(holdMs) {
      rig.down();
      rig.up(holdMs);
    },
  };
  return rig;
}
