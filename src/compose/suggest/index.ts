/**
 * Suggestions and shorthand: pure logic. No React, no DOM, no clock.
 * Data (word list, blocklist, built-in shorthand) is passed in by the caller.
 */

export {
  WORD_CHARACTER,
  WORD_TOKEN,
  checkShorthandEntry,
  currentToken,
  endsSentence,
  finishedWord,
  hasLetter,
  normaliseWord,
  previousWord,
  suggestMode,
} from "./tokens";
export type { ShorthandFormatError, SuggestMode } from "./tokens";
export { ABSENT_RANK, COUNT_CAP, compareCandidates } from "./rank";
export type { Candidate } from "./rank";
export { buildWordIndex, createWordIndexBuilder } from "./word-index";
export type { WordIndex, WordIndexBuilder } from "./word-index";
export { createShorthandExpander, mergeShorthand } from "./expander";
export type { Expander, ExpanderContext, ExpansionCandidate, ShorthandEntry } from "./expander";
export { MAX_SUGGESTIONS, computeSuggestions, isAllowed } from "./suggest";
export type { SuggestInput, Suggestion, SuggestionKind } from "./suggest";
export { extractLearning } from "./learn";
export type { Learning } from "./learn";
