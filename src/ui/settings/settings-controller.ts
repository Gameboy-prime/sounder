/**
 * Settings controller: connects the switch, the settings navigator, the switch checks, the
 * timing guard, the settings store, the speaker and the sound service, and publishes one
 * immutable snapshot for the Settings screen. It exists so every setting, including the ones
 * that could lose the switch, can be changed with the switch alone.
 *
 * Switch path (one-switch.md): tap moves on (steps in the number editor), hold chooses
 * (confirms), long hold goes back (cancels). A long hold or Back in the group list leaves for
 * Compose. Each press is read on release with `scanGesture`, with the timing the timing guard
 * says is in force.
 *
 * Plain TypeScript with injected services, so it runs on virtual time in tests.
 * `useSettingsController` wraps it for React.
 */

import type { Session } from "../../compose";
import type { Clock, EventTarget_, Scheduler, SwitchHub } from "../../input";
import type { SettingsStore, Theme } from "../../state";
import type { SoundService, Speaker } from "../../speech";
import { createAnnouncer, createEmitter } from "../shared/emitter";
import { scanGesture } from "../shared/scan-gesture";
import type { ComposeHub, ScreenHub } from "../shared/screen-hub";
import type { StrayKeyNotice } from "../shared/stray-key-notice";
import { createSwitchPresses } from "../shared/switch-presses";
import type { FinishedPress, FinishedRawPress } from "../shared/switch-presses";
import { createSettingsChecks } from "./settings-checks";
import type { DataAction, SettingsContext } from "./settings-model";
import { settingsNavReduce } from "./settings-nav";
import type { SettingsEffect, SettingsNavResult } from "./settings-nav";
import { buildSettingsSnapshot } from "./settings-snapshot";
import type { SettingsSnapshot } from "./settings-snapshot";
import { TEST_VOICE_SENTENCE } from "./settings-text";
import { INITIAL_SETTINGS_VIEW, viewAnnouncement } from "./settings-views";
import type { SettingsView } from "./settings-views";
import { createTimingGuard } from "./timing-guard";

export interface SettingsControllerDeps {
  hub: ComposeHub & Partial<Pick<ScreenHub, "onInterrupt">>;
  /** The real hub, to deliver a source that is being turned on while its check is shown. */
  switches: Pick<SwitchHub, "setEnabledSources">;
  /** Where raw keys are read during key capture and the switch check (the window). */
  keys: EventTarget_;
  /** Held back while raw keys are read, so a key the operator is choosing is not "stray". */
  strayKeys?: Pick<StrayKeyNotice, "suspend">;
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

export function createSettingsController(deps: SettingsControllerDeps): SettingsController {
  const { speaker, sound, settings, session } = deps;
  const changes = createEmitter();
  const leaves = createEmitter();
  const checks = createSettingsChecks(deps);
  const timing = createTimingGuard(session);

  let view: SettingsView = INITIAL_SETTINGS_VIEW;
  let started = false;
  let unsubscribers: (() => void)[] = [];
  let snapshot: SettingsSnapshot;

  const presses = createSwitchPresses(
    { ...deps, rawKeys: checks.rawKeys },
    {
      onPress,
      acceptsRawKey: (code) => checks.accepts(view, code),
      onRawPress,
      changed: emit,
    },
  );

  function context(): SettingsContext {
    return {
      settings: settings.getSettings(),
      voices: speaker.voices.map((voice) => ({
        uri: voice.voiceURI,
        label: `${voice.name} (${voice.lang})`,
      })),
      speechAvailable: speaker.isAvailable(),
      vibrationSupported: deps.vibrationSupported,
      usingSource: presses.activeSource(),
      systemTheme: deps.systemTheme(),
    };
  }

  const announcer = createAnnouncer(viewAnnouncement(view, context()));

  function rebuild(): void {
    snapshot = buildSettingsSnapshot({
      view,
      context: context(),
      announcement: announcer.current(),
      timing: timing.timingFor(view, presses.activeSource() ?? "keyboard"),
      now: presses.now(),
      pressStartedAt: presses.pressStartedAt(),
      persistence: settings.persistence(),
    });
  }

  function emit(): void {
    rebuild();
    changes.emit();
  }

  /** Carries out one effect; returns true when it asks to leave the screen. */
  function carryOut(effect: SettingsEffect, texts: string[]): boolean {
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
        timing.restoreAdaptive();
        return false;
      case "data":
        deps.data[effect.action]();
        return false;
    }
  }

  /** Moves to the result's view and carries out its effects. Returns true to leave. */
  function apply(result: SettingsNavResult): boolean {
    const before = view;
    timing.follow(before, result.view, presses.activeSource() ?? "keyboard");
    view = result.view;
    const texts: string[] = [];
    let leave = false;
    for (const effect of result.effects) leave = carryOut(effect, texts) || leave;
    if (texts.length > 0) announcer.announce(texts.join(" "));
    checks.follow(before, view);
    return leave;
  }

  function onPress(press: FinishedPress): void {
    const gesture = scanGesture(
      press.upAt - press.downAt,
      timing.timingFor(view, press.source),
      settings.getSettings().keyingMode === "two-switch",
      press.switchId,
    );
    if (gesture === "ignored") return;
    const result = settingsNavReduce(view, gesture, context());
    const rejected = result.effects.some((effect) => effect.type === "rejected");
    // The cue first, so it is not delayed by the store write.
    if (gesture === "choose" && !rejected) sound.playItemChosen();
    if (!apply(result)) return;
    // Publish the last view before the App moves on, so nothing reads a stale snapshot.
    emit();
    leaves.emit();
  }

  function onRawPress(press: FinishedRawPress): void {
    const outcome = checks.read(view, press, context());
    if (outcome === null) return;
    if (outcome.checkPassed) sound.playItemChosen();
    apply(outcome.result);
  }

  rebuild();

  return {
    getSnapshot: () => snapshot,
    subscribe: changes.subscribe,
    start() {
      if (started) return;
      started = true;
      unsubscribers = [
        settings.subscribe(() => emit()),
        speaker.subscribeVoices(emit),
        session.subscribe(emit),
      ];
      presses.start();
      emit();
    },
    stop() {
      if (!started) return;
      started = false;
      presses.stop();
      for (const off of unsubscribers) off();
      unsubscribers = [];
      checks.leave(view);
    },
    onLeave: leaves.subscribe,
  };
}
