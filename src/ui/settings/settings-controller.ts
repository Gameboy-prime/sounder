/**
 * Settings_Controller: connects the switch, the scan gestures, the settings navigator, the
 * Settings_Store, the session's timing, the Speaker and the Sound_Service for the
 * Settings_Screen, and publishes one immutable snapshot for the screen to render.
 *
 * Plain TypeScript with injected hub, clock, scheduler, speaker, sound, store and session, so
 * it runs on virtual time in tests. `useSettingsController` wraps it for React.
 *
 * Switch path (one-switch.md): each press is classified on release with `scanGesture` and the
 * session's effective timing for its source, as Compose and Phrases do; while the Number_Editor
 * is open, with the timing in force when it opened (Requirement 12.5). Tap moves on (steps in the
 * editor), hold chooses (confirms), long hold goes back (cancels). The adaptive state is never
 * written here.
 *
 * Feedback: every down starts the sidetone and the sounder click and publishes a snapshot in the
 * same call. Frames are requested only while a switch is down; no timer moves the highlight.
 */

import type { Session } from "../../compose";
import type { EffectiveTiming } from "../../engine";
import { classifyPress } from "../../engine";
import type {
  Clock,
  EventTarget_,
  Scheduler,
  SwitchEvent,
  SwitchHub,
  SwitchSource,
} from "../../input";
import type { SettingsStore, Theme } from "../../state";
import type { SoundService, Speaker } from "../../speech";
import type { LiveAnnouncement } from "../shared/LiveRegion";
import { scanGesture } from "../shared/scan-gesture";
import type { ComposeHub, ScreenHub } from "../shared/screen-hub";
import { createRawKeyReader } from "./raw-keys";
import type { DataAction, SettingsContext } from "./settings-model";
import { captureKey, completeCheck, navReduce } from "./settings-nav";
import type { NavResult, SettingsEffect } from "./settings-nav";
import { buildSettingsSnapshot } from "./settings-snapshot";
import type { SettingsSnapshot } from "./settings-snapshot";
import { TEST_VOICE_SENTENCE } from "./settings-text";
import { INITIAL_VIEW, viewAnnouncement } from "./settings-views";
import type { SettingsView } from "./settings-views";
import { activeSwitchKeys, proofKeys, proofStep } from "./switch-check";

export interface SettingsControllerDeps {
  hub: ComposeHub & Partial<Pick<ScreenHub, "onInterrupt">>;
  /** The real hub, to deliver a source that is being turned on while its check is shown. */
  switches: Pick<SwitchHub, "setEnabledSources">;
  /** Where raw keys are read during Key_Capture and the keying and key checks (the window). */
  keys: EventTarget_;
  clock: Clock;
  scheduler: Scheduler;
  speaker: Speaker;
  sound: SoundService;
  settings: SettingsStore;
  session: Session;
  vibrationSupported: boolean;
  systemTheme: () => Theme;
  /** The Data group's actions, which reach stores this screen does not own. */
  data: Readonly<Record<DataAction, () => void>>;
}

export interface SettingsController {
  getSnapshot(): SettingsSnapshot;
  subscribe(listener: () => void): () => void;
  start(): void;
  stop(): void;
  /** Fires on a long hold, or Back, in the group list. The App shows Compose. */
  onLeave(listener: () => void): () => void;
}

interface Press {
  readonly source: SwitchSource;
  readonly downAt: number;
  readonly switchId: SwitchEvent["switchId"];
}

export function createSettingsController(deps: SettingsControllerDeps): SettingsController {
  const { hub, clock, scheduler, speaker, sound, settings, session } = deps;

  let view: SettingsView = INITIAL_VIEW;
  let press: Press | null = null;
  let rawDownAt: number | null = null;
  let activeSource: SwitchSource | null = hub.getFirstSource();
  let announcement: LiveAnnouncement = { id: 0, text: "" };
  /** The timing presses are read with while the Number_Editor is open. */
  let editorTiming: EffectiveTiming | null = null;
  let adaptiveSnapshot = session.snapshotAdaptive();
  let proofProgress = 0;
  let now = clock.now();
  let frameCancel: (() => void) | null = null;
  let started = false;
  let unsubscribers: (() => void)[] = [];
  const listeners = new Set<() => void>();
  const leaveListeners = new Set<() => void>();
  let snapshot: SettingsSnapshot;

  const rawKeys = createRawKeyReader(deps.keys, clock, {
    onDown: onRawDown,
    onUp: onRawUp,
  });

  function context(): SettingsContext {
    return {
      settings: settings.getSettings(),
      voices: speaker.voices.map((voice) => ({
        uri: voice.voiceURI,
        label: `${voice.name} (${voice.lang})`,
      })),
      speechAvailable: speaker.isAvailable(),
      vibrationSupported: deps.vibrationSupported,
      usingSource: activeSource,
      systemTheme: deps.systemTheme(),
    };
  }

  function timingInForce(source: SwitchSource): EffectiveTiming {
    return view.kind === "number" && editorTiming ? editorTiming : session.effective(source);
  }

  function rebuild(): void {
    snapshot = buildSettingsSnapshot({
      view,
      ctx: context(),
      announcement,
      timing: timingInForce(activeSource ?? "keyboard"),
      now,
      pressStartedAt: press?.downAt ?? rawDownAt,
      persistence: settings.persistence(),
    });
  }

  function emit(): void {
    rebuild();
    for (const listener of [...listeners]) listener();
  }

  // ── effects ─────────────────────────────────────────────────────────────

  function applyEffect(effect: SettingsEffect, texts: string[]): boolean {
    switch (effect.type) {
      case "store":
        settings.update(effect.change);
        return false;
      case "announce":
        texts.push(effect.text);
        return false;
      case "rejected":
        sound.playRejected();
        texts.push(effect.reason);
        return false;
      case "leave":
        return true;
      case "sample-sound":
        sound.playSample(effect.mode);
        return false;
      case "test-voice":
        speaker.speak(TEST_VOICE_SENTENCE);
        return false;
      case "reset-learned":
        session.resetAdaptiveAll();
        return false;
      case "timing-undo":
        settings.update({ timing: effect.previous });
        session.restoreAdaptive(adaptiveSnapshot);
        return false;
      case "data":
        deps.data[effect.action]();
        return false;
    }
  }

  /** Moves to the result's view, keeping the switch and raw keys in step. Returns true to leave. */
  function apply(result: NavResult): boolean {
    const before = view;
    if (result.view.kind === "timing-check" && before.kind !== "timing-check") {
      adaptiveSnapshot = session.snapshotAdaptive();
    }
    if (result.view.kind === "number" && before.kind !== "number") {
      editorTiming = session.effective(activeSource ?? "keyboard");
    }
    view = result.view;
    const texts: string[] = [];
    let leave = false;
    for (const effect of result.effects) leave = applyEffect(effect, texts) || leave;
    if (texts.length > 0) announcement = { id: announcement.id + 1, text: texts.join(" ") };
    syncChecks(before);
    return leave;
  }

  /** Raw keys are read only during Key_Capture and the key checks; a new source is on only during its check. */
  function syncChecks(before: SettingsView): void {
    const reading =
      view.kind === "key-capture" ||
      (view.kind === "switch-check" && view.proposal.kind !== "sources");
    if (reading) rawKeys.start();
    else rawKeys.stop();
    if (view.kind === "switch-check" && before.kind !== "switch-check") {
      proofProgress = 0;
      if (view.proposal.kind === "sources") {
        const current = settings.getSettings().enabledSources;
        deps.switches.setEnabledSources(new Set([...current, ...view.proposal.sources]));
      }
    }
    if (before.kind === "switch-check" && view.kind !== "switch-check") {
      deps.switches.setEnabledSources(new Set(settings.getSettings().enabledSources));
    }
  }

  function handleGesture(gesture: "next" | "choose" | "back"): boolean {
    const result = navReduce(view, gesture, context());
    const rejected = result.effects.some((e) => e.type === "rejected");
    // The cue first, so it is not delayed by the store write.
    if (gesture === "choose" && !rejected) sound.playItemChosen();
    return apply(result);
  }

  // ── raw keys (Key_Capture and key checks) ──────────────────────────────

  function onRawDown(code: string, at: number): void {
    if (!isProofKey(code)) return;
    now = at;
    rawDownAt = at;
    sound.startSidetone();
    sound.playSounderDown();
    emit();
    schedule();
  }

  function isProofKey(code: string): boolean {
    const s = settings.getSettings();
    if (view.kind === "key-capture") return !activeSwitchKeys(s).includes(code);
    return view.kind === "switch-check" && proofKeys(view.proposal, s).includes(code);
  }

  function onRawUp(code: string, durationMs: number, at: number): void {
    if (!isProofKey(code)) return;
    now = at;
    rawDownAt = null;
    sound.stopSidetone();
    sound.playSounderUp();
    const ctx = context();
    if (view.kind === "key-capture") {
      apply(captureKey(view, code, ctx));
    } else if (view.kind === "switch-check") {
      const result = classifyPress(durationMs, session.effective("keyboard"));
      const step = proofStep(view.proposal, ctx.settings, proofProgress, { code, result });
      proofProgress = step.progress;
      if (step.done) {
        sound.playItemChosen();
        apply(completeCheck(view, ctx));
      }
    }
    emit();
  }

  // ── switch events ───────────────────────────────────────────────────────

  function onSwitch(event: SwitchEvent): void {
    activeSource = event.source;
    now = event.timestamp;
    if (event.type === "down") {
      if (press) return;
      sound.ensureRunning();
      press = { source: event.source, downAt: event.timestamp, switchId: event.switchId };
      sound.startSidetone();
      sound.playSounderDown();
      emit();
      schedule();
      return;
    }
    // An "up" whose "down" this screen did not see (the press that chose Settings): ignore it.
    if (!press) return;
    const finished = press;
    press = null;
    sound.stopSidetone();
    sound.playSounderUp();
    const gesture = scanGesture(
      event.timestamp - finished.downAt,
      timingInForce(finished.source),
      settings.getSettings().keyingMode === "two-switch",
      finished.switchId,
    );
    const leave = gesture === "ignored" ? false : handleGesture(gesture);
    emit();
    if (leave) for (const listener of [...leaveListeners]) listener();
  }

  // ── frames (only while a switch is down) ────────────────────────────────

  function schedule(): void {
    if (frameCancel || !started || (press === null && rawDownAt === null)) return;
    frameCancel = scheduler.requestFrame(onFrame);
  }

  function onFrame(): void {
    frameCancel = null;
    now = clock.now();
    emit();
    schedule();
  }

  /** The Alarm took the switch: drop the press without reading it, and leave any check. */
  function onInterrupt(): void {
    press = null;
    rawDownAt = null;
    sound.stopSidetone();
    frameCancel?.();
    frameCancel = null;
    emit();
  }

  announcement = { id: 1, text: viewAnnouncement(view, context()) };
  rebuild();

  return {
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
      unsubscribers = [
        hub.subscribe(onSwitch),
        settings.subscribe(() => emit()),
        speaker.subscribeVoices(emit),
        session.subscribe(emit),
      ];
      if (hub.onInterrupt) unsubscribers.push(hub.onInterrupt(onInterrupt));
      hub.start();
      emit();
    },
    stop() {
      if (!started) return;
      hub.stop();
      for (const off of unsubscribers) off();
      unsubscribers = [];
      started = false;
      rawKeys.stop();
      if (view.kind === "switch-check") {
        deps.switches.setEnabledSources(new Set(settings.getSettings().enabledSources));
      }
      frameCancel?.();
      frameCancel = null;
      sound.stopSidetone();
      press = null;
    },
    onLeave(listener) {
      leaveListeners.add(listener);
      return () => {
        leaveListeners.delete(listener);
      };
    },
  };
}
