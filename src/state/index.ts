/**
 * Persisted state stores: what other folders use.
 *
 * Every store reaches localStorage through the guard in guarded-storage.ts. All keys live
 * under "sounder:v1:*", and a shape change needs a migration.
 *
 * Stores: settings, vocabulary (learned words, word pairs, operator shorthand), quick phrases,
 * the "Ready offline" seen flag, the welcome choice and the learn progress.
 */

export type {
  KeyingMode,
  ReducedMotionSetting,
  SettableSource,
  Settings,
  SettingsStore,
  Theme,
  TimingSettings,
} from "./types";
export type { Persistence } from "./guarded-storage";
export {
  DEFAULT_SETTINGS,
  DEFAULT_TIMING,
  MINIMUM_PRESS_STEP_MS,
  RESERVED_KEYS,
  TEXT_SCALE_MAX,
  TEXT_SCALE_MIN,
  VOICE_RANGE,
  isSafeTiming,
  largestSafeMinimumPress,
  timingConfigOf,
} from "./settings";
export { createSettingsStore } from "./settings-store";
export { VOCABULARY_KEY, createVocabularyStore } from "./vocabulary-store";
export type { VocabularyStore } from "./vocabulary-store";
export {
  PHRASE_LIST_MAX,
  addPhrase,
  addRejection,
  deletePhrase,
  movePhraseUp,
  normalisePhrase,
  parsePhrases,
  restoreDefaultPhrases,
} from "./phrases";
export type { AddRejection, PhraseList } from "./phrases";
export { createPhrasesStore } from "./phrases-store";
export type { PhrasesPersistence, PhrasesStore } from "./phrases-store";
export { OFFLINE_READY_SEEN_KEY, createOfflineNoteStore } from "./offline-note-store";
export type { OfflineNoteStore } from "./offline-note-store";
export { WELCOME_CHOICE_KEY, createWelcomeChoiceStore } from "./welcome-choice-store";
export type { WelcomeChoice, WelcomeChoiceStore } from "./welcome-choice-store";
export type { LearnProgress, LessonLengths } from "./learn-progress";
export { createLearnProgressStore } from "./learn-progress-store";
export type { LearnProgressStore } from "./learn-progress-store";
export { ALL_DONE, NONE_DONE, createHintStore } from "./hint-store";
export type { HintId, HintRecord, HintStore } from "./hint-store";
