/**
 * Builds the browser services once: the switch hub, speaker, sound service, settings, the
 * phrases store, the session and the Alarm_Controller. The App shell owns them; screens receive
 * them as dependencies.
 *
 * The Alarm_Controller is built with the real hub and is its only subscriber. Every screen
 * subscribes to `alarm.screenHub`, which forwards switch events only while the Alarm is idle.
 */

import { createBrowserEnvironment, createSwitchHub } from "../input";
import type { BrowserEnvironment, Clock, Scheduler, SwitchHub } from "../input";
import type { WallClock } from "../ui/compose/compose-controller";
import { createSuggestionService } from "../ui/compose/suggestion-service";
import type { SuggestionService } from "../ui/compose/suggestion-service";
import { createAlarmController } from "../ui/alarm";
import type { AlarmController } from "../ui/alarm";
import { BLOCKLIST, BUILT_IN_SHORTHAND, loadWordListText } from "../data";
import { createSession } from "../compose";
import type { Session } from "../compose";
import { createBrowserAudioContext, createSoundService, createSpeaker } from "../speech";
import type { SoundService, Speaker, SpeechSynthesisLike } from "../speech";
import { createComposeSettingsStore, createOfflineNoteStore, createPhrasesStore, createVocabularyStore } from "../state";
import type { ComposeSettingsStore, PhrasesStore, VocabularyStore } from "../state";
import { safeSessionStorage, saveCarryOver, takeCarryOver } from "./carry-over";
import { createPwaStatus } from "./pwa-status";
import type { PwaAdapter, PwaStatus } from "./pwa-status";

export interface AppServices {
  /** The real Switch_Hub. Only the Alarm_Controller subscribes to it. */
  readonly hub: SwitchHub;
  readonly clock: Clock;
  readonly wallClock: WallClock;
  readonly scheduler: Scheduler;
  readonly speaker: Speaker;
  readonly sound: SoundService;
  readonly settings: ComposeSettingsStore;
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
  /** The Ready_Note, the Update_Item and the service worker behind a PwaAdapter. */
  readonly pwa: PwaStatus;
}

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
  const vocabulary = createVocabularyStore();
  const hub = createSwitchHub(env);
  const speaker = createSpeaker(synth);
  const sound = createSoundService(createBrowserAudioContext);
  // The Message and log carried over from the reload that applied an update, if any (D6).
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
  return {
    hub,
    clock: env.clock,
    wallClock: { now: () => Date.now() },
    scheduler: env.scheduler,
    speaker,
    sound,
    settings: createComposeSettingsStore(),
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
  };
}

let services: AppServices | null = null;

/** The one set of services for this page, built on first use with the given options. */
export function getServices(options?: ServicesOptions): AppServices {
  services ??= createServices(options);
  return services;
}
