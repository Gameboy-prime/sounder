/**
 * Switch presses for a screen controller: the part every switch screen does the same way.
 *
 * - Every down starts the sidetone and the sounder click and reports at once, so the key and the
 *   meter move in the same frame (one-switch.md rule 7); every up stops them.
 * - An up whose down this screen did not see (the press that opened the screen) is ignored.
 * - Frames run only while the switch is down, or while the screen asks for them (a letter that
 *   is waiting to commit); nothing runs while idle.
 * - When the Alarm takes the switch mid-press, the press is dropped without being read.
 *
 * Plain TypeScript with an injected hub, clock, scheduler and sound service.
 */

import type { Clock, Scheduler, SwitchEvent, SwitchSource } from "../../input";
import type { SoundService } from "../../speech";
import type { ComposeHub, ScreenHub } from "./screen-hub";

export interface FinishedPress {
  readonly source: SwitchSource;
  readonly switchId: SwitchEvent["switchId"];
  readonly downAt: number;
  readonly upAt: number;
}

export interface SwitchPressesDeps {
  readonly hub: ComposeHub & Partial<Pick<ScreenHub, "onInterrupt">>;
  readonly clock: Clock;
  readonly scheduler: Scheduler;
  readonly sound: SoundService;
}

export interface SwitchPressHandlers {
  /** A switch went down; feedback has already started. */
  onDown?(event: SwitchEvent): void;
  /** A press seen from its down ended. */
  onPress(press: FinishedPress): void;
  /** A frame while frames are wanted, with the clock's time. */
  onFrame?(now: number): void;
  /** True while the screen needs frames with the switch up. */
  wantsFrames?(): boolean;
  /** The Alarm took the switch. */
  onInterrupt?(): void;
  /** Something the screen shows changed: publish a snapshot. */
  changed(): void;
}

export interface SwitchPresses {
  start(): void;
  stop(): void;
  /** When the switch went down, or null while it is up. */
  pressStartedAt(): number | null;
  activeSource(): SwitchSource | null;
  /** Clock time at the last event or frame. */
  now(): number;
  /** Asks for frames again after the screen starts waiting for something (a letter pause). */
  schedule(): void;
}

export function createSwitchPresses(
  deps: SwitchPressesDeps,
  handlers: SwitchPressHandlers,
): SwitchPresses {
  const { hub, clock, scheduler, sound } = deps;
  let press: { source: SwitchSource; switchId: SwitchEvent["switchId"]; downAt: number } | null =
    null;
  let activeSource: SwitchSource | null = hub.getFirstSource();
  let now = clock.now();
  let frameCancel: (() => void) | null = null;
  let started = false;
  let unsubscribers: (() => void)[] = [];

  function schedule(): void {
    if (frameCancel || !started) return;
    if (press === null && !(handlers.wantsFrames?.() ?? false)) return;
    frameCancel = scheduler.requestFrame(onFrame);
  }

  function onFrame(): void {
    frameCancel = null;
    now = clock.now();
    handlers.onFrame?.(now);
    handlers.changed();
    schedule();
  }

  function onSwitch(event: SwitchEvent): void {
    activeSource = event.source;
    now = event.timestamp;
    if (event.type === "down") {
      if (press) return;
      sound.ensureRunning();
      press = { source: event.source, switchId: event.switchId, downAt: event.timestamp };
      sound.startSidetone();
      sound.playSounderDown();
      handlers.changed();
      handlers.onDown?.(event);
      schedule();
      return;
    }
    if (!press) return;
    const finished: FinishedPress = { ...press, upAt: event.timestamp };
    press = null;
    sound.stopSidetone();
    sound.playSounderUp();
    handlers.onPress(finished);
    handlers.changed();
    schedule();
  }

  function onInterrupt(): void {
    press = null;
    sound.stopSidetone();
    frameCancel?.();
    frameCancel = null;
    handlers.onInterrupt?.();
    handlers.changed();
  }

  return {
    start() {
      if (started) return;
      started = true;
      unsubscribers = [hub.subscribe(onSwitch)];
      if (hub.onInterrupt) unsubscribers.push(hub.onInterrupt(onInterrupt));
      hub.start();
    },
    stop() {
      if (!started) return;
      hub.stop();
      for (const off of unsubscribers) off();
      unsubscribers = [];
      started = false;
      frameCancel?.();
      frameCancel = null;
      sound.stopSidetone();
      press = null;
    },
    pressStartedAt: () => press?.downAt ?? null,
    activeSource: () => activeSource,
    now: () => now,
    schedule,
  };
}
