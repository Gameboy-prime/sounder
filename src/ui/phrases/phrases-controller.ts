/**
 * Phrases controller: connects the switch, the phrases navigator, the phrases store, the
 * session's composer, the speaker and the sound service for the Phrases screen, and exposes
 * one immutable snapshot for the screen to render.
 *
 * Plain TypeScript with injected services, so it runs on virtual time in tests.
 * `usePhrasesController` wraps it for React.
 *
 * Switch path (one-switch.md): each press is read on release with `scanGesture` and the
 * session's effective timing for its source, the same timing Compose uses. Tap moves to the
 * next item (wrapping), hold chooses it, long hold goes back one level and leaves the screen
 * from the top level. No timer moves the highlight or leaves the screen.
 *
 * It never writes adaptive timing state and never teaches the vocabulary, because a phrase
 * chosen from a list says nothing about how the operator keys or which words they use.
 */

import { composerReduce } from "../../compose";
import type { Session } from "../../compose";
import type { EffectiveTiming } from "../../engine";
import type { Clock, Scheduler, SwitchSource } from "../../input";
import type { Settings, SettingsStore, PhrasesPersistence, PhrasesStore } from "../../state";
import type { SoundService, Speaker } from "../../speech";
import type { LiveAnnouncement } from "../shared/announce";
import { createAnnouncer, createEmitter } from "../shared/emitter";
import type { ScanItemView } from "../shared/ScanList";
import { scanGesture } from "../shared/scan-gesture";
import type { ComposeHub, ScreenHub } from "../shared/screen-hub";
import { createSwitchPresses } from "../shared/switch-presses";
import type { FinishedPress } from "../shared/switch-presses";
import type { WallClock } from "../shared/wall-clock";
import {
  INITIAL_PHRASES_VIEW,
  itemAnnouncement,
  navItems,
  phrasesNavReduce,
  navTitle,
  normaliseView,
  unavailableNotes,
} from "./phrases-nav";
import type { PhrasesNavContext, PhrasesNavEffect, PhrasesView } from "./phrases-nav";

export interface PhrasesControllerDeps {
  /**
   * The hub. In the App this is the alarm controller's ScreenHub; when it has `onInterrupt`,
   * the controller listens for interrupts while started. The plain fake hub in tests still fits.
   */
  hub: ComposeHub & Partial<Pick<ScreenHub, "onInterrupt">>;
  clock: Clock;
  wallClock: WallClock;
  scheduler: Scheduler;
  speaker: Speaker;
  sound: SoundService;
  settings: SettingsStore;
  session: Session;
  phrases: PhrasesStore;
}

export interface PhrasesSnapshot {
  readonly view: PhrasesView;
  readonly title: string;
  readonly items: readonly ScanItemView[];
  /** Why an item is left out of the list ("Add current message is not available. ..."). */
  readonly unavailable: readonly string[];
  /** The phrase spoken last on this visit, or null. */
  readonly lastSaid: string | null;
  readonly announcement: LiveAnnouncement;
  readonly activeSource: SwitchSource | null;
  readonly timing: EffectiveTiming;
  /** Clock time at the last event or frame. */
  readonly now: number;
  /** When the switch went down, or null while it is up. */
  readonly pressStartedAt: number | null;
  readonly speechUnavailable: boolean;
  readonly persistence: PhrasesPersistence;
  /** True while the phrase list is empty. */
  readonly empty: boolean;
  readonly settings: Settings;
}

export interface PhrasesController {
  getSnapshot(): PhrasesSnapshot;
  subscribe(listener: () => void): () => void;
  start(): void;
  stop(): void;
  /** Fires on a "leave" effect (a long hold or Back at the top level). The App shows Compose. */
  onLeave(listener: () => void): () => void;
}

export function createPhrasesController(deps: PhrasesControllerDeps): PhrasesController {
  const { clock, wallClock, speaker, sound, settings, session, phrases } = deps;
  const changes = createEmitter();
  const leaves = createEmitter();

  let view: PhrasesView = INITIAL_PHRASES_VIEW;
  let lastSaid: string | null = null;
  let started = false;
  let unsubscribers: (() => void)[] = [];
  let snapshot: PhrasesSnapshot;

  const presses = createSwitchPresses(deps, { onPress, changed: emit });

  function context(): PhrasesNavContext {
    return { phrases: phrases.getPhrases(), message: session.getComposer().message };
  }

  // The first announcement says where the operator is.
  const opening = context();
  const announcer = createAnnouncer(
    `${navTitle(view, opening)}. ${itemAnnouncement(navItems(view, opening)[0])}`,
  );

  function rebuild(): void {
    const current = context();
    // The phrase list can change under the view (Restore defaults, a delete), so keep the
    // highlight on an item that still exists.
    view = normaliseView(view, current);
    const activeSource = presses.activeSource();
    snapshot = {
      view,
      title: navTitle(view, current),
      items: navItems(view, current),
      unavailable: unavailableNotes(view, current),
      lastSaid,
      announcement: announcer.current(),
      activeSource,
      timing: session.effective(activeSource ?? "keyboard"),
      now: presses.now(),
      pressStartedAt: presses.pressStartedAt(),
      speechUnavailable: !speaker.isAvailable(),
      persistence: phrases.persistence(),
      empty: current.phrases.length === 0,
      settings: settings.getSettings(),
    };
  }

  function emit(): void {
    rebuild();
    changes.emit();
  }

  // ── effects ─────────────────────────────────────────────────────────────

  function speakPhrase(text: string): void {
    speaker.speak(text);
    const result = composerReduce(
      session.getComposer(),
      { type: "log-phrase", text, timestamp: clock.now() },
      wallClock.now(),
    );
    session.setComposer(result.state);
    lastSaid = text;
    announcer.announce(`Spoken: ${text}`);
  }

  /** Carries out the navigator's effects. Returns true when the operator asked to leave. */
  function applyEffects(effects: readonly PhrasesNavEffect[]): boolean {
    let leave = false;
    const texts: string[] = [];
    for (const effect of effects) {
      switch (effect.type) {
        case "speak":
          speakPhrase(effect.text);
          break;
        case "add":
          phrases.add(effect.text);
          break;
        case "move-up":
          phrases.moveUp(effect.index);
          break;
        case "delete":
          phrases.remove(effect.index);
          break;
        case "restore":
          phrases.restoreDefaults();
          break;
        case "leave":
          leave = true;
          break;
        case "rejected":
          sound.playRejected();
          texts.push(effect.reason);
          break;
        case "announce":
          texts.push(effect.text);
          break;
      }
    }
    if (texts.length > 0) announcer.announce(texts.join(" "));
    return leave;
  }

  function onPress(press: FinishedPress): void {
    const gesture = scanGesture(
      press.upAt - press.downAt,
      session.effective(press.source),
      settings.getSettings().keyingMode === "two-switch",
      press.switchId,
    );
    if (gesture === "ignored") return;
    const result = phrasesNavReduce(view, gesture, context());
    const rejected = result.effects.some((effect) => effect.type === "rejected");
    // The cue first, so the sound is not delayed by the store write.
    if (gesture === "choose" && !rejected) sound.playItemChosen();
    view = result.view;
    if (!applyEffects(result.effects)) return;
    // Publish the last view before the App moves on, so nothing reads a stale snapshot.
    emit();
    leaves.emit();
  }

  function applySettings(next: Settings): void {
    sound.setMode(next.soundMode);
    speaker.setVoiceURI(next.voiceURI);
  }

  rebuild();

  return {
    getSnapshot: () => snapshot,
    subscribe: changes.subscribe,
    start() {
      if (started) return;
      started = true;
      applySettings(settings.getSettings());
      unsubscribers = [
        settings.subscribe((next) => {
          applySettings(next);
          emit();
        }),
        speaker.subscribeVoices(emit),
        phrases.subscribe(emit),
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
    },
    onLeave: leaves.subscribe,
  };
}
