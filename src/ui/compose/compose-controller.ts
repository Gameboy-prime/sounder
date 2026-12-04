/**
 * Compose controller: connects the switch, the keyer, the action menu, the composer and the
 * suggestions, and exposes one immutable snapshot for the screen to render. Injected services
 * let it run on virtual time in tests; `useComposeController` wraps it for React.
 *
 * Switch path (one-switch.md):
 *   - Menu closed: presses key Morse through the keyer. A long hold opens the menu.
 *   - Menu open: the same press, read with the same thresholds, drives the menu:
 *     tap moves to the next item, hold chooses, long hold closes (or cancels a confirmation).
 *
 * Frames run only while a press is down or a letter or space is pending, so the app is idle
 * when nothing is.
 */

import type { KeyerEvent, KeyerOutput } from "../../engine";
import type { SwitchSource } from "../../input";
import type { Settings } from "../../state";
import { createAnnouncer, createEmitter } from "../shared/emitter";
import { DEFAULT_PRESS_CONTROL, pressWords } from "../shared/keyboard-detection";
import { scanGesture } from "../shared/scan-gesture";
import { createSwitchPresses } from "../shared/switch-presses";
import type { FinishedPress } from "../shared/switch-presses";
import { createComposeActions } from "./compose-actions";
import type {
  ComposeController,
  ComposeControllerDeps,
  ComposeSnapshot,
} from "./compose-controller-types";
import { createComposeKeyer } from "./compose-keyer";
import { createComposeHints } from "./compose-hints";
import { createComposerLink } from "./composer-link";
import { giveKeyerFeedback } from "./keyer-feedback";
import type { NavigationTarget } from "./menu-registry";
import { createMenuRunner } from "./menu-runner";
import { createSuggestionTracker, withSuggestionAnnouncement } from "./suggestion-tracker";

export function createComposeController(deps: ComposeControllerDeps): ComposeController {
  const { hub, speaker, sound, settings, session, suggestions } = deps;
  const tracker = createSuggestionTracker(suggestions);
  const announcer = createAnnouncer();
  const changes = createEmitter();
  const alarms = createEmitter();
  const navigations = createEmitter<NavigationTarget>();
  const keyer = createComposeKeyer(session, settings.getSettings().keyingMode);
  /** Whether the press that is down went to the menu, decided when it went down. */
  let pressInMenu = false;
  let nothingToSay = false;
  let notice: ComposeSnapshot["notice"] = null;
  let lastSpoken: ComposeSnapshot["lastSpoken"] = null;
  let spokenCount = 0;
  let started = false;
  let unsubscribers: (() => void)[] = [];
  let snapshot: ComposeSnapshot;

  const message = () => session.getComposer().message;
  const hints = createComposeHints(
    deps.hints,
    () => pressWords(deps.pressControl?.(presses.activeSource()) ?? DEFAULT_PRESS_CONTROL).target,
  );
  const applyToComposer = createComposerLink({
    ...deps,
    announcer,
    onNothingToSay: () => void (nothingToSay = true),
    onAlarm: () => alarms.emit(),
    onSpoken: (text) => {
      spokenCount += 1;
      lastSpoken = { text, id: spokenCount };
      hints.feed({ type: "message-spoken" });
    },
  });
  const menu = createMenuRunner({
    ...deps,
    withSuggestions: suggestions !== undefined,
    actions: createComposeActions({
      ...deps,
      applyToComposer,
      message,
      tracker,
      showLearnedCleared: () => void (notice = "learned-cleared"),
      raiseAlarm: () => alarms.emit(),
    }),
    announcer,
    onClosed: () => {
      keyer.reset();
      hints.feed({ type: "menu-closed" });
    },
    onNavigate(target) {
      if (target === "phrases") hints.feed({ type: "phrases-opened" });
      // Publish the closed menu first, so a listener reading the snapshot sees it closed.
      emit();
      navigations.emit(target);
    },
  });
  const announcing = { tracker, announcer, message, menuOpen: () => menu.isOpen() };
  const keyerPending = () => !menu.isOpen() && keyer.pending();
  const presses = createSwitchPresses(deps, {
    onDown({ timestamp, switchId, source }) {
      nothingToSay = false;
      notice = null;
      lastSpoken = null;
      pressInMenu = menu.isOpen();
      if (pressInMenu) return;
      runKeyer({ type: "down", timestamp, switchId }, source);
      emit();
    },
    onPress,
    onFrame(now) {
      if (presses.pressStartedAt() !== null || !keyerPending()) return;
      runKeyer({ type: "tick", timestamp: now }, presses.activeSource() ?? "keyboard");
    },
    wantsFrames: keyerPending,
    // The alarm took the switch: no half-keyed letter or armed space survives, and the menu
    // closes without a word.
    onInterrupt() {
      keyer.reset();
      menu.move("close");
    },
    changed: emit,
  });

  function rebuild(): void {
    const activeSource = presses.activeSource();
    const pressStartedAt = presses.pressStartedAt();
    const { sequence, lastUpTime } = keyer.state();
    snapshot = {
      composer: session.getComposer(),
      sequence,
      activeSource,
      timing: session.effective(activeSource ?? "keyboard"),
      now: presses.now(),
      pressStartedAt,
      letterPauseStartedAt: sequence.length > 0 && pressStartedAt === null ? lastUpTime : null,
      menu: menu.view(),
      speechUnavailable: !speaker.isAvailable(),
      announcement: announcer.current(),
      nothingToSay,
      settings: settings.getSettings(),
      suggestions: tracker.views(message()),
      wordListStatus: suggestions ? suggestions.status() : "off",
      notice,
      hint: hints.hint(),
      hintAnnouncement: hints.announcement(),
      hintsPending: hints.pending(),
      lastSpoken,
    };
  }

  function emit(): void {
    rebuild();
    changes.emit();
  }

  function runKeyer(event: KeyerEvent, source: SwitchSource): void {
    const outputs = keyer.step(event, source);
    const messageBefore = message();
    // Sound cues play before any suggestion is computed, so the operator hears the letter
    // without waiting on the word list.
    withSuggestionAnnouncement(announcing, () => {
      for (const output of outputs) {
        if (output.type !== "long-hold") {
          applyToComposer(output);
          giveKeyerFeedback(output, { ...deps, announcer });
          continue;
        }
        // The keyer has committed anything pending; the menu starts with a clean keyer.
        keyer.reset();
        menu.open(tracker.views(message()));
        return;
      }
    });
    feedHints(outputs, messageBefore);
  }

  /** Tells the hint sequence what this step did, after the step's own announcement. */
  function feedHints(outputs: readonly KeyerOutput[], messageBefore: string): void {
    for (const output of outputs) {
      if (output.type === "character") hints.feed({ type: "letter-committed" });
      else if (output.type === "space") hints.feed({ type: "word-ended" });
      else if (output.type === "long-hold") hints.feed({ type: "menu-opened" });
    }
    if (message() !== messageBefore && !menu.isOpen() && tracker.views(message()).length > 0) {
      hints.feed({ type: "suggestions-shown" });
    }
  }

  function onPress({ source, switchId, downAt, upAt }: FinishedPress): void {
    if (!pressInMenu) {
      runKeyer({ type: "up", timestamp: upAt, switchId }, source);
      return;
    }
    const timing = session.effective(source);
    const gesture = scanGesture(upAt - downAt, timing, keyer.twoSwitch(), switchId);
    if (gesture === "choose") withSuggestionAnnouncement(announcing, () => menu.move("choose"));
    else if (gesture !== "ignored") menu.move(gesture);
  }

  function applySettings(next: Settings): void {
    sound.setMode(next.soundMode);
    speaker.setVoiceURI(next.voiceURI);
    if (keyer.setMode(next.keyingMode)) hub.setSwitchingMode(next.keyingMode);
  }

  rebuild();

  return {
    getSnapshot: () => snapshot,
    subscribe: changes.subscribe,
    start() {
      if (started) return;
      started = true;
      applySettings(settings.getSettings());
      if (keyer.twoSwitch()) hub.setSwitchingMode("two-switch");
      unsubscribers = [
        settings.subscribe((next) => {
          applySettings(next);
          emit();
        }),
        speaker.subscribeVoices(emit),
      ];
      if (suggestions) unsubscribers.push(suggestions.subscribe(emit));
      presses.start();
      emit();
      // After the first render, so the word list never delays the first frame.
      suggestions?.load();
    },
    stop() {
      if (!started) return;
      started = false;
      presses.stop();
      for (const off of unsubscribers) off();
      unsubscribers = [];
    },
    clearSpoken() {
      if (lastSpoken === null) return;
      lastSpoken = null;
      emit();
    },
    onAlarm: alarms.subscribe,
    onNavigate: navigations.subscribe,
  };
}
