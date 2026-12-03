/**
 * Persisted state stores.
 *
 * Uses Zustand with the persist middleware. All keys live under "sounder:v1:*" in
 * localStorage. Shape changes require a migration.
 *
 * Implemented: settings (every setting, version 2), vocabulary (learned words, word pairs,
 * operator shorthand), quick phrases (Phrase_Ops and the Phrases_Store), the "Ready offline" seen
 * flag, the Welcome_Choice and the Learn_Progress.
 */

export type {
  KeyboardKeys,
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
  DEFAULT_KEYBOARD_KEYS,
  DEFAULT_SETTINGS,
  DEFAULT_TIMING,
  MINIMUM_PRESS_STEP_MS,
  RESERVED_KEYS,
  SETTABLE_SOURCES,
  SETTINGS_KEY,
  SETTINGS_VERSION,
  TEXT_SCALE_MAX,
  TEXT_SCALE_MIN,
  VOICE_RANGE,
  dotDashThresholdMs,
  isSafeTiming,
  largestSafeMinimumPress,
  migrateSettings,
  sanitiseSettings,
  sanitiseTiming,
  timingConfigOf,
} from "./settings";
export { createSettingsStore } from "./settings-store";
export {
  DEFAULT_LIMITS,
  EMPTY_VOCABULARY,
  MAX_LEARNED_WORDS,
  MAX_WORD_PAIRS,
  VOCABULARY_KEY,
  VOCABULARY_VERSION,
  addShorthandEntry,
  clearLearned,
  enforceLimits,
  learnFromText,
  removeShorthandEntry,
  sanitiseVocabulary,
  serialiseVocabulary,
} from "./vocabulary";
export type { CountEntry, VocabularyData, VocabularyLimits, VocabularyState } from "./vocabulary";
export { createVocabularyStore } from "./vocabulary-store";
export type { VocabularyStore, VocabularyView } from "./vocabulary-store";
export {
  PHRASES_KEY,
  PHRASES_VERSION,
  PHRASE_LIST_MAX,
  PHRASE_MAX_LENGTH,
  addPhrase,
  addRejection,
  deletePhrase,
  migratePhrases,
  movePhraseUp,
  normalisePhrase,
  parsePhrases,
  phraseKey,
  restoreDefaultPhrases,
  serialisePhrases,
} from "./phrases";
export type { AddRejection, AddResult, PhraseList, PhrasesData } from "./phrases";
export { createPhrasesStore } from "./phrases-store";
export type { PhrasesPersistence, PhrasesStore } from "./phrases-store";
export { OFFLINE_READY_SEEN_KEY, createOfflineNoteStore } from "./offline-note-store";
export type { OfflineNoteStore } from "./offline-note-store";
export {
  WELCOME_CHOICE_KEY,
  createWelcomeChoiceStore,
  parseWelcomeChoice,
} from "./welcome-choice-store";
export type { WelcomeChoice, WelcomeChoiceStore } from "./welcome-choice-store";
export { EMPTY_PROGRESS, LEARN_PROGRESS_KEY, sanitiseProgress } from "./learn-progress";
export type { LearnProgress, LessonLengths } from "./learn-progress";
export { createLearnProgressStore } from "./learn-progress-store";
export type { LearnProgressStore } from "./learn-progress-store";
