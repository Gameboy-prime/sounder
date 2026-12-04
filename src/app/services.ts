/**
 * Builds the browser services once: the switch hub, speaker, sound service, haptics, the stores
 * (settings, phrases, vocabulary, welcome choice, lesson progress), the session and the
 * alarm controller. The App shell owns them; screens receive them as dependencies. The stored
 * settings are applied to the hub, session, speaker, sound and haptics here, before any screen
 * can take a press, and again on every change.
 *
 * The alarm controller is built with the real hub and is its only subscriber. Every screen
 * subscribes to `alarm.screenHub`, which forwards switch events only while the Alarm is idle.
 */

import { createBrowserEnvironment, createHaptics, createSwitchHub } from "../input";
import type { BrowserEnvironment, Clock, Haptics, Scheduler, SwitchHub } from "../input";
import type { WallClock } from "../ui/shared/wall-clock";
import {
  hasPhysicalKeyboard,
  listenedKeys,
  resolvePressControl,
  strayKeyNotice,
} from "../ui/shared/keyboard-detection";
import type { PressControlSource } from "../ui/shared/keyboard-detection";
import { createStrayKeyNotice } from "../ui/shared/stray-key-notice";
import type { StrayKeyNotice } from "../ui/shared/stray-key-notice";
import { createSuggestionService } from "../ui/compose/suggestion-service";
import type { SuggestionService } from "../ui/compose/suggestion-service";
import { createAlarmController } from "../ui/alarm";
import type { AlarmController } from "../ui/alarm";
import { BLOCKLIST, BUILT_IN_SHORTHAND, LESSONS, loadWordListText } from "../data";
import { createSession } from "../compose";
import type { Session } from "../compose";
import { buildTargets } from "../engine";
import { createBrowserAudioContext, createSoundService, createSpeaker } from "../speech";
import type { SoundService, Speaker, SpeechSynthesisLike } from "../speech";
import {
  createLearnProgressStore,
  createOfflineNoteStore,
  createPhrasesStore,
  createSettingsStore,
  createHintStore,
  createWelcomeChoiceStore,
} from "../state";
import type {
  LearnProgressStore,
  LessonLengths,
  PhrasesStore,
  SettingsStore,
  VocabularyStore,
  HintStore,
  WelcomeChoiceStore,
} from "../state";
import { createSettingsApplier } from "./apply-settings";
import { safeSessionStorage, saveCarryOver, takeCarryOver } from "./carry-over";
import { createPwaStatus } from "./pwa-status";
import type { PwaAdapter, PwaStatus } from "./pwa-status";
import { createVocabulary } from "./vocabulary";

export interface AppServices {
  /** The real switch hub. Only the alarm controller subscribes to it. */
  readonly hub: SwitchHub;
  readonly clock: Clock;
  readonly wallClock: WallClock;
  readonly scheduler: Scheduler;
  readonly speaker: Speaker;
  readonly sound: SoundService;
  readonly settings: SettingsStore;
  readonly vocabulary: VocabularyStore;
  readonly suggestions: SuggestionService;
  /** One per page: the Message, the log and the per-source timing survive screen changes. */
  readonly session: Session;
  /** The quick phrases, persisted under `sounder:v1:phrases`. */
  readonly phrases: PhrasesStore;
  /** Routes the switch to the visible screen while idle; raises and stops the Alarm. */
  readonly alarm: AlarmController;
  /** The browser environment, for the window and document targets. */
  readonly env: BrowserEnvironment;
  /** The ready note, the Update item and the service worker behind a PwaAdapter. */
  readonly pwa: PwaStatus;
  /** Vibration pulses, behind the pulse limiter. */
  readonly haptics: Haptics;
  /** True where the device can vibrate; the Sound group shows Vibration only then. */
  readonly vibrationSupported: boolean;
  readonly welcomeChoice: WelcomeChoiceStore;
  /** Which first-session hints in Compose are done. */
  readonly hints: HintStore;
  readonly learnProgress: LearnProgressStore;
  /** Names what the operator presses, from the device and the stored settings. */
  readonly pressControl: PressControlSource;
  /** The line for a key Sounder does not listen to. Started and stopped by the App shell. */
  readonly strayKeys: StrayKeyNotice;
}

/** How many targets each lesson has, so stored progress can be checked against it. */
export const LESSON_LENGTHS: LessonLengths = new Map(
  LESSONS.map((lesson) => [
    lesson.number,
    buildTargets(
      lesson.letters,
      lesson.practice.map((item) => item.text),
    ).length,
  ]),
);

export interface ServicesOptions {
  /** The service worker adapter. Absent in tests and wherever no worker is registered. */
  readonly pwa?: PwaAdapter;
}

/** Builds a new set of services. The App uses one set per page through `getServices()`. */
export function createServices(options?: ServicesOptions): AppServices {
  const env = createBrowserEnvironment();
  const synth: SpeechSynthesisLike | null =
    typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null;
  // Learned words stay on this device. The store falls back to memory if storage is unavailable.
  const vocabulary = createVocabulary();
  const hub = createSwitchHub(env);
  const speaker = createSpeaker(synth);
  const sound = createSoundService(createBrowserAudioContext);
  // The message and log carried over from the reload that applied an update, if any.
  const session = createSession(takeCarryOver(safeSessionStorage()));
  const alarm = createAlarmController({
    hub,
    windowTarget: env.windowTarget,
    documentTarget: env.documentTarget,
    clock: env.clock,
    scheduler: env.scheduler,
    sound,
    speaker,
    session,
  });
  const pwa = createPwaStatus({
    adapter: options?.pwa ?? null,
    hub: alarm.screenHub,
    seen: createOfflineNoteStore(),
    isAlarmActive: () => alarm.getSnapshot().active,
    saveCarryOver: () => saveCarryOver(safeSessionStorage(), session.getComposer()),
  });
  const settings = createSettingsStore();
  const haptics = createHaptics(env.vibration);
  // Stored settings reach every service now, before any screen can take a press.
  const applySettings = createSettingsApplier({ hub, session, speaker, sound, haptics });
  applySettings(settings.getSettings());
  settings.subscribe(applySettings);
  // The screen hub forwards a press only while the Alarm is idle, so no press pulse can reach
  // the alarm overlay; the flag also silences letter pulses, so the alarm is the only signal.
  alarm.screenHub.subscribe((event) => {
    if (event.type === "down") haptics.pressPulse(event.timestamp);
  });
  alarm.subscribe(() => haptics.setAlarmActive(alarm.getSnapshot().active));
  // The device is read once: a keyboard does not come and go while the page is open.
  const hasKeyboard = hasPhysicalKeyboard();
  const pressControl: PressControlSource = (activeSource) => {
    const { keyboardKeys, keyingMode } = settings.getSettings();
    return resolvePressControl({ hasKeyboard, activeSource, keys: keyboardKeys, keyingMode });
  };
  const strayKeys = createStrayKeyNotice({
    target: env.windowTarget,
    hub,
    listensTo: () => {
      const { keyboardKeys, keyingMode } = settings.getSettings();
      return listenedKeys(keyboardKeys, keyingMode);
    },
    message: strayKeyNotice,
  });
  return {
    hub,
    clock: env.clock,
    wallClock: { now: () => Date.now() },
    scheduler: env.scheduler,
    speaker,
    sound,
    settings,
    vocabulary,
    suggestions: createSuggestionService({
      vocabulary,
      builtInShorthand: BUILT_IN_SHORTHAND,
      blocklist: BLOCKLIST,
      loadWordList: loadWordListText,
      scheduler: env.scheduler,
    }),
    session,
    phrases: createPhrasesStore(),
    alarm,
    pwa,
    env,
    haptics,
    vibrationSupported: env.vibration !== null,
    welcomeChoice: createWelcomeChoiceStore(),
    hints: createHintStore(),
    learnProgress: createLearnProgressStore(LESSON_LENGTHS),
    pressControl,
    strayKeys,
  };
}

let services: AppServices | null = null;

/** The one set of services for this page, built on first use with the given options. */
export function getServices(options?: ServicesOptions): AppServices {
  services ??= createServices(options);
  return services;
}
