/**
 * Persisted state stores.
 *
 * Uses Zustand with the persist middleware. All keys live under "sounder:v1:*" in
 * localStorage. Shape changes require a migration.
 *
 * Implemented: compose settings (sound mode, voice, text size, keying mode), vocabulary
 * (learned words, word pairs, operator shorthand), quick phrases (Phrase_Ops and the Phrases_Store),
 * and the "Ready offline" seen flag.
 * Later specs: the rest of Settings.
 */

export type { ComposeSettings, ComposeSettingsStore, KeyingMode } from "./types";
export {
  COMPOSE_SETTINGS_KEY,
  COMPOSE_SETTINGS_VERSION,
  DEFAULT_COMPOSE_SETTINGS,
  TEXT_SCALE_MAX,
  TEXT_SCALE_MIN,
  createComposeSettingsStore,
  sanitiseSettings,
} from "./settings-store";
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
