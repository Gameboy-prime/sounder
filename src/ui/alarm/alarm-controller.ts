/**
 * Alarm_Controller: the only subscriber to the real Switch_Hub. It runs the Alarm_Machine on
 * virtual time, routes switch events to the visible screen only while the Alarm is idle, and
 * starts and stops the Alarm's side effects exactly once per change.
 *
 * Routing (Requirements 17.1, 17.5, 18.3): each hub event is reduced first. When the machine
 * was idle before the event, the event goes on to the screen listeners of `screenHub`.
 * Otherwise it is consumed, so while the Alarm is active (or draining the release of the press
 * that stopped it) the switch does nothing else. As a further guard, an `up` reaches a screen
 * only when its `down` did, so a release can never leak to a screen that did not see the press.
 *
 * Raise (`raise()`, Requirement 13.9): any screen's alarm request ends here. On the machine's
 * `raised` output: `sound.startAlarm()` once, whatever the Sound_Mode; speech availability is
 * recorded; the raise id increases; and each `onInterrupt` listener is called once, deferred to
 * the end of the hub dispatch when the raise happens inside one (for example keyed SOS
 * committing on a down), so no screen controller is re-entered halfway through its `onSwitch`.
 * A second raise while active gives no output, so nothing repeats (Requirement 13.7).
 *
 * Speech (Requirement 16): `overlayShown(raiseId)` speaks "I need help" once per raise, after the
 * overlay has rendered, and only when the Speaker is available. The text never reaches the
 * Composer.
 *
 * Stop (Requirements 17.2, 18.1, 19): a press that went down during the Alarm stops it when it
 * has been held for the operator's Effective_Long_Hold of its source, while still down. Frames
 * come from the injected Scheduler, one at a time and only while such a press is down, and each
 * tick takes its time from the injected Clock (Requirement 17.8). The Stop_Button calls
 * `stopFromButton()`. On the `stopped` output: `sound.stopAlarm()`, `speaker.cancel()` and the
 * polite announcement "Alarm stopped". There is no timer that stops the Alarm (Requirement 19.6).
 *
 * Forced release (Requirement 17.12, design D3): capture-phase `blur` on the window and
 * `visibilitychange` to hidden on the document send `cancel-press` before the hub's own
 * (bubble-phase) listeners release the press. The press ends without stopping the Alarm.
 *
 * It reads the session's effective timing and never writes adaptive state (Requirement 17.6).
 * No React, no DOM globals, no clock reads other than the injected Clock, no timers.
 */

import { alarmHoldElapsed, alarmReduce, initialAlarmState } from "../../engine";
import type { AlarmEvent, AlarmOutput, AlarmPress, AlarmState } from "../../engine";
import type { Session } from "../../compose";
import type {
  Clock,
  DocumentTarget,
  EventTarget_,
  Scheduler,
  SwitchEvent,
  SwitchHub,
} from "../../input";
import type { AlarmSoundStatus, SoundService, Speaker } from "../../speech";
import type { LiveAnnouncement } from "../shared/LiveRegion";
import type { ScreenHub } from "../shared/screen-hub";

/** What the Alarm speaks once per raise. */
export const ALARM_SPEECH = "I need help";
/** The polite announcement when the Alarm stops. */
export const ALARM_STOPPED_TEXT = "Alarm stopped";

export interface AlarmControllerDeps {
  hub: Pick<SwitchHub, "subscribe" | "setSwitchingMode" | "getFirstSource">;
  /** Receives a capture-phase "blur" listener. */
  windowTarget: EventTarget_;
  /** Receives a capture-phase "visibilitychange" listener. */
  documentTarget: DocumentTarget;
  clock: Clock;
  scheduler: Scheduler;
  sound: SoundService;
  speaker: Speaker;
  session: Session;
}

export interface AlarmSnapshot {
  /** True while the machine is active (not idle and not draining). */
  readonly active: boolean;
  /** Increases on each raise. 0 before the first. */
  readonly raiseId: number;
  /** How long the live press has been held, or null when no press begun during the Alarm is down. */
  readonly holdElapsedMs: number | null;
  /** The Effective_Long_Hold of the live press, or null when there is none. */
  readonly longHoldMs: number | null;
  /**
   * True while a press that began before the Alarm is still down. It is ignored for its whole
   * length, so the overlay tells the operator to let go first.
   */
  readonly pressIgnored: boolean;
  readonly soundStatus: AlarmSoundStatus | null;
  /** Whether the Speaker was unavailable when the Alarm was raised. */
  readonly speechUnavailable: boolean;
  /** "Alarm stopped", with a new id on each stop. Empty text before the first stop. */
  readonly stoppedAnnouncement: LiveAnnouncement;
}

export interface AlarmController {
  /** The hub screens subscribe to. Its `start` and `stop` do nothing. */
  readonly screenHub: ScreenHub;
  raise(): void;
  stopFromButton(): void;
  /** The overlay calls this after it has rendered raise `raiseId`. */
  overlayShown(raiseId: number): void;
  getSnapshot(): AlarmSnapshot;
  subscribe(listener: () => void): () => void;
  /** Subscribes to the hub, the two capture listeners and the alarm sound status. Idempotent. */
  start(): void;
  stop(): void;
}

const CAPTURE = { capture: true } as const;

function switchKey(event: SwitchEvent): string {
  return `${event.source}:${event.switchId}`;
}

export function createAlarmController(deps: AlarmControllerDeps): AlarmController {
  const { hub, windowTarget, documentTarget, clock, scheduler, sound, speaker, session } = deps;

  let state: AlarmState = initialAlarmState;
  let raiseId = 0;
  let spokenFor = 0;
  let speechUnavailable = false;
  let stoppedAnnouncement: LiveAnnouncement = { id: 0, text: "" };
  let now = clock.now();
  let frameCancel: (() => void) | null = null;
  let started = false;
  let unsubscribers: (() => void)[] = [];
  let dispatching = false;
  let interruptPending = false;

  /** Switches that are down, by source and switch id, as the hub reported them. */
  const down = new Set<string>();
  /** Switches whose current down was forwarded to the screens. */
  const forwarded = new Set<string>();

  const listeners = new Set<() => void>();
  const screenListeners = new Set<(event: SwitchEvent) => void>();
  const interruptListeners = new Set<() => void>();
  let snapshot: AlarmSnapshot;

  function livePress(): Extract<AlarmPress, { kind: "live" }> | null {
    return state.kind === "active" && state.press.kind === "live" ? state.press : null;
  }

  function rebuild(): void {
    const live = livePress();
    snapshot = {
      active: state.kind === "active",
      raiseId,
      holdElapsedMs: alarmHoldElapsed(state, now),
      longHoldMs: live ? live.longHoldMs : null,
      pressIgnored: state.kind === "active" && state.press.kind === "pre-alarm",
      soundStatus: sound.alarmStatus(),
      speechUnavailable,
      stoppedAnnouncement,
    };
  }

  function emit(): void {
    rebuild();
    for (const listener of [...listeners]) listener();
  }

  // ── machine ─────────────────────────────────────────────────────────────

  function fireInterrupts(): void {
    interruptPending = false;
    for (const listener of [...interruptListeners]) listener();
  }

  function handleOutputs(outputs: readonly AlarmOutput[]): void {
    for (const output of outputs) {
      switch (output.type) {
        case "raised":
          sound.startAlarm();
          speechUnavailable = !speaker.isAvailable();
          raiseId += 1;
          // The screens drop their press and reset; after the current dispatch, if inside one.
          if (dispatching) interruptPending = true;
          else fireInterrupts();
          break;
        case "stopped":
          sound.stopAlarm();
          speaker.cancel();
          stoppedAnnouncement = { id: stoppedAnnouncement.id + 1, text: ALARM_STOPPED_TEXT };
          break;
        case "up-consumed":
          break;
      }
    }
  }

  /** Reduces one event, applies its outputs and keeps the frame loop in step. Returns the state before. */
  function apply(event: AlarmEvent): AlarmState {
    const before = state;
    const result = alarmReduce(state, event);
    state = result.state;
    handleOutputs(result.outputs);
    schedule();
    return before;
  }

  // ── frames (only while a press begun during the Alarm is down) ──────────

  function schedule(): void {
    if (livePress() === null) {
      frameCancel?.();
      frameCancel = null;
      return;
    }
    if (frameCancel || !started) return;
    frameCancel = scheduler.requestFrame(onFrame);
  }

  function onFrame(): void {
    frameCancel = null;
    now = clock.now();
    apply({ type: "tick", timestamp: now });
    emit();
  }

  // ── switch events ───────────────────────────────────────────────────────

  function onSwitch(event: SwitchEvent): void {
    const key = switchKey(event);
    now = event.timestamp;
    if (event.type === "down") down.add(key);
    else down.delete(key);

    const machineEvent: AlarmEvent =
      event.type === "down"
        ? {
            type: "down",
            timestamp: event.timestamp,
            longHoldMs: session.effective(event.source).longHoldThresholdMs,
          }
        : { type: "up", timestamp: event.timestamp };

    dispatching = true;
    try {
      const before = apply(machineEvent);
      if (before.kind === "idle") {
        // Forward, but never an up whose down the screens did not see.
        const forward = event.type === "down" || forwarded.has(key);
        if (event.type === "down") forwarded.add(key);
        else forwarded.delete(key);
        if (forward) for (const listener of [...screenListeners]) listener(event);
      } else {
        forwarded.delete(key);
        // A down during the Alarm may be the first gesture the audio context gets.
        if (event.type === "down") sound.ensureRunning();
      }
    } finally {
      dispatching = false;
    }
    if (interruptPending) fireInterrupts();
    emit();
  }

  function cancelPress(): void {
    now = clock.now();
    const before = state;
    apply({ type: "cancel-press", timestamp: now });
    if (state !== before) emit();
  }

  const onBlur = (): void => cancelPress();
  const onVisibility = (): void => {
    if (documentTarget.visibilityState === "hidden") cancelPress();
  };

  // ── screen hub ──────────────────────────────────────────────────────────

  const screenHub: ScreenHub = {
    subscribe(listener) {
      screenListeners.add(listener);
      return () => {
        screenListeners.delete(listener);
      };
    },
    // The real hub keeps running across screen changes; only the Alarm_Controller owns it.
    start() {},
    stop() {},
    setSwitchingMode: (mode) => hub.setSwitchingMode(mode),
    getFirstSource: () => hub.getFirstSource(),
    onInterrupt(listener) {
      interruptListeners.add(listener);
      return () => {
        interruptListeners.delete(listener);
      };
    },
  };

  rebuild();

  return {
    screenHub,
    raise() {
      now = clock.now();
      const before = state;
      apply({ type: "raise", timestamp: now, pressInProgress: down.size > 0 });
      if (state !== before) emit();
    },
    stopFromButton() {
      now = clock.now();
      const before = state;
      apply({ type: "stop-button", timestamp: now });
      if (state !== before) emit();
    },
    overlayShown(id) {
      if (state.kind !== "active" || id !== raiseId || spokenFor === raiseId) return;
      spokenFor = raiseId;
      if (!speaker.isAvailable()) return;
      speaker.speak(ALARM_SPEECH);
    },
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    start() {
      if (started) return;
      started = true;
      windowTarget.addEventListener("blur", onBlur, CAPTURE);
      documentTarget.addEventListener("visibilitychange", onVisibility, CAPTURE);
      unsubscribers = [
        hub.subscribe(onSwitch),
        sound.subscribeAlarmStatus(() => emit()),
        () => windowTarget.removeEventListener("blur", onBlur, CAPTURE),
        () => documentTarget.removeEventListener("visibilitychange", onVisibility, CAPTURE),
      ];
      schedule();
      emit();
    },
    stop() {
      if (!started) return;
      started = false;
      for (const off of unsubscribers) off();
      unsubscribers = [];
      frameCancel?.();
      frameCancel = null;
    },
  };
}
