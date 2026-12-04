/**
 * Switch presses for a screen controller: the part every switch screen does the same way.
 *
 * - Every down starts the sidetone and the sounder click and reports at once, so the key and the
 *   meter move in the same frame (one-switch.md rule 7); every up stops them.
 * - One press is down at a time, whichever channel it came from: a second down is ignored, and
 *   so is an up whose down this screen did not see (the press that opened the screen).
 * - Frames run only while the switch is down, or while the screen asks for them (a letter that
 *   is waiting to commit); nothing runs while idle.
 * - When the alarm takes the switch mid-press, the press is dropped without being read.
 * - Settings also reads keys the hub does not deliver (key capture and the switch check). Those
 *   raw keys feed the same feedback and frames, through a second press channel.
 *
 * Every up cancels a queued frame and then asks again only if one is wanted. Before this module
 * was shared, Phrases did this and Compose and Settings left a frame queued after the last up;
 * cancelling is kept because a screen that wants nothing should hold nothing, and it is what the
 * Phrases tests already pin. A screen with a letter waiting still gets exactly one new frame.
 *
 * Plain TypeScript with an injected hub, clock, scheduler and sound service.
 */

import type { Clock, Scheduler, SwitchEvent, SwitchSource } from "../../input";
import type { SoundService } from "../../speech";
import type { ComposeHub, ScreenHub } from "./screen-hub";

/** A press that is down: where it came from and when. */
interface Press {
  readonly source: SwitchSource;
  readonly switchId: SwitchEvent["switchId"];
  readonly downAt: number;
}

export interface FinishedPress extends Press {
  readonly upAt: number;
}

/** A raw key press that ended, for the screen to read by its key code. */
export interface FinishedRawPress {
  readonly code: string;
  readonly durationMs: number;
  readonly upAt: number;
}

/** Keys read outside the hub. Each down and up carries a timestamp from the injected clock. */
export interface RawKeySource {
  /** Returns the unsubscribe function. */
  subscribe(handlers: {
    onDown(code: string, at: number): void;
    onUp(code: string, durationMs: number, at: number): void;
  }): () => void;
}

export interface SwitchPressesDeps {
  readonly hub: ComposeHub & Partial<Pick<ScreenHub, "onInterrupt">>;
  readonly clock: Clock;
  readonly scheduler: Scheduler;
  readonly sound: SoundService;
  /** Settings' second press channel; the other screens read the hub alone. */
  readonly rawKeys?: RawKeySource;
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
  /** The alarm took the switch. */
  onInterrupt?(): void;
  /** Something the screen shows changed: publish a snapshot. */
  changed(): void;
  /** Which raw keys count as presses right now; others get no feedback at all. */
  acceptsRawKey?(code: string): boolean;
  /** A raw key press seen from its down ended. */
  onRawPress?(press: FinishedRawPress): void;
}

export interface SwitchPresses {
  start(): void;
  stop(): void;
  /** When the switch (or a raw key) went down, or null while both are up. */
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
  let press: Press | null = null;
  let rawPress: { readonly code: string; readonly downAt: number } | null = null;
  let activeSource: SwitchSource | null = hub.getFirstSource();
  let now = clock.now();
  let frameCancel: (() => void) | null = null;
  let started = false;
  let unsubscribers: (() => void)[] = [];

  function cancelFrame(): void {
    frameCancel?.();
    frameCancel = null;
  }

  function schedule(): void {
    if (frameCancel || !started) return;
    const down = press !== null || rawPress !== null;
    if (!down && !(handlers.wantsFrames?.() ?? false)) return;
    frameCancel = scheduler.requestFrame(onFrame);
  }

  function onFrame(): void {
    frameCancel = null;
    now = clock.now();
    handlers.onFrame?.(now);
    handlers.changed();
    schedule();
  }

  function startFeedback(): void {
    sound.ensureRunning();
    sound.startSidetone();
    sound.playSounderDown();
  }

  function stopFeedback(): void {
    sound.stopSidetone();
    sound.playSounderUp();
    cancelFrame();
  }

  function onSwitch(event: SwitchEvent): void {
    activeSource = event.source;
    now = event.timestamp;
    if (event.type === "down") {
      // One press at a time across both channels, so one up never silences another's sidetone.
      if (press || rawPress) return;
      press = { source: event.source, switchId: event.switchId, downAt: event.timestamp };
      startFeedback();
      handlers.changed();
      handlers.onDown?.(event);
      schedule();
      return;
    }
    if (!press) return;
    const finished: FinishedPress = { ...press, upAt: event.timestamp };
    press = null;
    stopFeedback();
    handlers.onPress(finished);
    handlers.changed();
    schedule();
  }

  function onRawDown(code: string, at: number): void {
    if (press || rawPress || !(handlers.acceptsRawKey?.(code) ?? false)) return;
    now = at;
    rawPress = { code, downAt: at };
    startFeedback();
    handlers.changed();
    schedule();
  }

  function onRawUp(code: string, durationMs: number, at: number): void {
    if (rawPress?.code !== code) return;
    now = at;
    rawPress = null;
    stopFeedback();
    handlers.onRawPress?.({ code, durationMs, upAt: at });
    handlers.changed();
    schedule();
  }

  function onInterrupt(): void {
    press = null;
    rawPress = null;
    sound.stopSidetone();
    cancelFrame();
    handlers.onInterrupt?.();
    handlers.changed();
  }

  return {
    start() {
      if (started) return;
      started = true;
      unsubscribers = [hub.subscribe(onSwitch)];
      if (hub.onInterrupt) unsubscribers.push(hub.onInterrupt(onInterrupt));
      if (deps.rawKeys) {
        unsubscribers.push(deps.rawKeys.subscribe({ onDown: onRawDown, onUp: onRawUp }));
      }
      hub.start();
    },
    stop() {
      if (!started) return;
      // The hub ends a press in flight with an "up" when it stops, so nothing stays stuck.
      hub.stop();
      for (const off of unsubscribers) off();
      unsubscribers = [];
      started = false;
      cancelFrame();
      sound.stopSidetone();
      press = null;
      rawPress = null;
    },
    pressStartedAt: () => press?.downAt ?? rawPress?.downAt ?? null,
    activeSource: () => activeSource,
    now: () => now,
    schedule,
  };
}
