/**
 * Phrases_Controller: connects the switch, the scan gestures, the phrases navigator, the
 * Phrases_Store, the session's Composer_State, the Speaker and the Sound_Service for the
 * Phrases_Screen, and exposes one immutable snapshot for the screen to render.
 *
 * Plain TypeScript with an injected hub, clock, wall clock, scheduler, speaker, sound, settings,
 * session and store, so it runs on virtual time in tests. `usePhrasesController` wraps it for React.
 *
 * Switch path (one-switch.md): each press is classified on release with `scanGesture` and the
 * session's effective timing for the press's source, the same timing Compose uses:
 * tap moves to the next item (wrapping), hold chooses it, long hold goes back one level (and
 * leaves the screen from the top level). A press below the minimum press is ignored.
 *
 * Feedback: every down plays the sidetone and the sounder click and publishes a snapshot in
 * the same call, and every up stops the sidetone and plays the release click. Frames are
 * requested only while the switch is down, so the Hold_Meter fills; nothing runs while idle.
 * There is no timer that moves the highlight or leaves the screen.
 *
 * It never writes adaptive timing state and never teaches the vocabulary.
 */

import { composerReduce } from "../../compose";
import type { Session } from "../../compose";
import type { EffectiveTiming } from "../../engine";
import type { Clock, Scheduler, SwitchEvent, SwitchSource } from "../../input";
import type { ComposeSettings, ComposeSettingsStore, PhrasesPersistence, PhrasesStore } from "../../state";
import type { SoundService, Speaker } from "../../speech";
import type { LiveAnnouncement } from "../shared/LiveRegion";
import type { ScanItemView } from "../shared/ScanList";
import { scanGesture } from "../shared/scan-gesture";
import type { ComposeHub, ScreenHub } from "../shared/screen-hub";
import type { WallClock } from "../compose/compose-controller";
import { INITIAL_VIEW, itemAnnouncement, navItems, navReduce, navTitle, normaliseView } from "./phrases-nav";
import type { NavContext, NavEffect, PhrasesView } from "./phrases-nav";

export type { WallClock } from "../compose/compose-controller";

export interface PhrasesControllerDeps {
  /**
   * The hub. In the App this is the Alarm_Controller's ScreenHub; when it has `onInterrupt`,
   * the controller listens for interrupts while started. The plain fake hub in tests still fits.
   */
  hub: ComposeHub & Partial<Pick<ScreenHub, "onInterrupt">>;
  clock: Clock;
  wallClock: WallClock;
  scheduler: Scheduler;
  speaker: Speaker;
  sound: SoundService;
  settings: ComposeSettingsStore;
  session: Session;
  phrases: PhrasesStore;
}

export interface PhrasesSnapshot {
  readonly view: PhrasesView;
  readonly title: string;
  readonly items: readonly ScanItemView[];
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
  /** True while the Phrase_List is empty. */
  readonly empty: boolean;
  readonly settings: ComposeSettings;
}

export interface PhrasesController {
  getSnapshot(): PhrasesSnapshot;
  subscribe(listener: () => void): () => void;
  start(): void;
  stop(): void;
  /** Fires on a "leave" effect (a long hold or Back at the top level). The App shows Compose. */
  onLeave(listener: () => void): () => void;
}

interface Press {
  readonly source: SwitchSource;
  readonly downAt: number;
  readonly switchId: SwitchEvent["switchId"];
}

export function createPhrasesController(deps: PhrasesControllerDeps): PhrasesController {
  const { hub, clock, wallClock, scheduler, speaker, sound, settings, session, phrases } = deps;

  let view: PhrasesView = INITIAL_VIEW;
  let press: Press | null = null;
  let activeSource: SwitchSource | null = hub.getFirstSource();
  let lastSaid: string | null = null;
  let announcement: LiveAnnouncement = { id: 0, text: "" };
  let now = clock.now();
  let frameCancel: (() => void) | null = null;
  let started = false;
  let unsubscribers: (() => void)[] = [];
  const listeners = new Set<() => void>();
  const leaveListeners = new Set<() => void>();
  let snapshot: PhrasesSnapshot;

  function context(): NavContext {
    return { phrases: phrases.getPhrases(), message: session.getComposer().message };
  }

  function announce(text: string): void {
    announcement = { id: announcement.id + 1, text };
  }

  function rebuild(): void {
    const ctx = context();
    // The list may have changed underneath (another tab is not possible, but be total): clamp.
    view = normaliseView(view, ctx);
    snapshot = {
      view,
      title: navTitle(view, ctx),
      items: navItems(view, ctx),
      lastSaid,
      announcement,
      activeSource,
      timing: session.effective(activeSource ?? "keyboard"),
      now,
      pressStartedAt: press ? press.downAt : null,
      speechUnavailable: !speaker.isAvailable(),
      persistence: phrases.persistence(),
      empty: ctx.phrases.length === 0,
      settings: settings.getSettings(),
    };
  }

  function emit(): void {
    rebuild();
    for (const listener of [...listeners]) listener();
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
    announce(`Spoken: ${text}`);
  }

  /** Applies the navigator's effects. Returns true when the operator asked to leave. */
  function applyEffects(effects: readonly NavEffect[]): boolean {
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
    if (texts.length > 0) announce(texts.join(" "));
    return leave;
  }

  function handleGesture(gesture: "next" | "choose" | "back"): boolean {
    const result = navReduce(view, gesture, context());
    const rejected = result.effects.some((e) => e.type === "rejected");
    // The cue first, so the sound is not delayed by the store write.
    if (gesture === "choose" && !rejected) sound.playItemChosen();
    view = result.view;
    return applyEffects(result.effects);
  }

  // ── switch events ───────────────────────────────────────────────────────

  function onSwitch(event: SwitchEvent): void {
    activeSource = event.source;
    now = event.timestamp;
    if (event.type === "down") {
      if (press) return;
      sound.ensureRunning();
      press = { source: event.source, downAt: event.timestamp, switchId: event.switchId };
      // Feedback first, within the same call.
      sound.startSidetone();
      sound.playSounderDown();
      emit();
      schedule();
      return;
    }
    // "up" with no matching "down" seen here (for example the press that chose Phrases): ignore.
    if (!press) return;
    const finished = press;
    press = null;
    sound.stopSidetone();
    sound.playSounderUp();
    frameCancel?.();
    frameCancel = null;
    const twoSwitch = settings.getSettings().keyingMode === "two-switch";
    const gesture = scanGesture(
      event.timestamp - finished.downAt,
      session.effective(finished.source),
      twoSwitch,
      finished.switchId,
    );
    const leave = gesture === "ignored" ? false : handleGesture(gesture);
    emit();
    if (leave) for (const listener of [...leaveListeners]) listener();
  }

  // ── frames (only while the switch is down) ──────────────────────────────

  function schedule(): void {
    if (frameCancel || !started || press === null) return;
    frameCancel = scheduler.requestFrame(onFrame);
  }

  function onFrame(): void {
    frameCancel = null;
    now = clock.now();
    emit();
    schedule();
  }

  // ── interrupt (the Alarm took the switch) ───────────────────────────────

  /** Drops the press without classifying it and keeps the view. */
  function onInterrupt(): void {
    press = null;
    sound.stopSidetone();
    frameCancel?.();
    frameCancel = null;
    emit();
  }

  // ── lifecycle ───────────────────────────────────────────────────────────

  function applySettings(next: ComposeSettings): void {
    sound.setMode(next.soundMode);
    speaker.setVoiceURI(next.voiceURI);
  }

  // The first announcement says where the operator is.
  {
    const ctx = context();
    announce(`${navTitle(view, ctx)}. ${itemAnnouncement(navItems(view, ctx)[0])}`);
  }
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
      applySettings(settings.getSettings());
      unsubscribers = [
        hub.subscribe(onSwitch),
        settings.subscribe((next) => {
          applySettings(next);
          emit();
        }),
        speaker.subscribeVoices(emit),
        phrases.subscribe(emit),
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
