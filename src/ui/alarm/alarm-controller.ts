/**
 * Alarm controller: the only subscriber to the real switch hub. Screens subscribe to its
 * `screenHub` instead, so that while the alarm sounds no screen can see a press. Keyed SOS on a
 * screen must never be followed by that screen acting on the same switch.
 * Kept in one file over 300 lines: routing, interrupts and stopping share one dispatch.
 *
 * Routing: each hub event goes to the alarm machine first. It reaches the screens only when
 * the machine was idle before the event, and an up reaches a screen only when its down did, so
 * a release can never leak to a screen that did not see the press.
 *
 * Interrupts: when the alarm is raised, every screen drops its press and resets. A raise can
 * happen inside a hub dispatch (keyed SOS commits on a down), so the interrupt waits until that
 * dispatch ends; otherwise a screen controller would be re-entered halfway through its own
 * switch handler.
 *
 * Stopping: a press that went down during the alarm stops it once it has been held for the
 * long hold of its source, while still down. A press that began before the alarm is ignored
 * for its whole length, because the operator was not pressing to stop it and might not know
 * the alarm started. The stop button stops it at once. No timer ever stops the alarm.
 *
 * Forced release: capture-phase `blur` and `visibilitychange` to hidden end the press before
 * the hub's own listeners release it, so the press ends without stopping the alarm.
 *
 * It reads the session's effective timing and never writes adaptive state, because a press
 * made in alarm says nothing about the operator's usual rhythm.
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
import type { LiveAnnouncement } from "../shared/announce";
import { createAnnouncer, createEmitter } from "../shared/emitter";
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
  /** The effective long hold of the live press, or null when there is none. */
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
  /**
   * The same words for the status line on screen: set when the Alarm stops and cleared by the
   * next press that reaches a screen (or the next raise), so what shows matches what happened.
   */
  readonly stoppedNotice: LiveAnnouncement | null;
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
  const stoppedAnnouncer = createAnnouncer();
  let stoppedNoticeShown = false;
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

  const changes = createEmitter();
  const screenEvents = createEmitter<SwitchEvent>();
  const interrupts = createEmitter();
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
      stoppedAnnouncement: stoppedAnnouncer.current(),
      stoppedNotice: stoppedNoticeShown ? stoppedAnnouncer.current() : null,
    };
  }

  function emit(): void {
    rebuild();
    changes.emit();
  }

  // ── machine ─────────────────────────────────────────────────────────────

  function fireInterrupts(): void {
    interruptPending = false;
    interrupts.emit();
  }

  function handleOutputs(outputs: readonly AlarmOutput[]): void {
    for (const output of outputs) {
      switch (output.type) {
        case "raised":
          sound.startAlarm();
          speechUnavailable = !speaker.isAvailable();
          raiseId += 1;
          stoppedNoticeShown = false;
          // The screens drop their press and reset; after the current dispatch, if inside one.
          if (dispatching) interruptPending = true;
          else fireInterrupts();
          break;
        case "stopped":
          sound.stopAlarm();
          speaker.cancel();
          stoppedAnnouncer.announce(ALARM_STOPPED_TEXT);
          stoppedNoticeShown = true;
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
        // The next press that reaches a screen ends the "Alarm stopped" line.
        if (event.type === "down") stoppedNoticeShown = false;
        // Forward, but never an up whose down the screens did not see.
        const forward = event.type === "down" || forwarded.has(key);
        if (event.type === "down") forwarded.add(key);
        else forwarded.delete(key);
        if (forward) screenEvents.emit(event);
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
    subscribe: screenEvents.subscribe,
    // The real hub keeps running across screen changes; only the alarm controller owns it.
    start() {},
    stop() {},
    setSwitchingMode: (mode) => hub.setSwitchingMode(mode),
    getFirstSource: () => hub.getFirstSource(),
    onInterrupt: interrupts.subscribe,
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
    subscribe: changes.subscribe,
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
