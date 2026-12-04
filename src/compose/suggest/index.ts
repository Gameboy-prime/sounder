/**
 * Suggestions and shorthand: pure logic, no React, no DOM, no clock. Data (word list,
 * blocklist, built-in shorthand) is passed in by the caller. Exports what other folders use.
 */

export { checkShorthandEntry, finishedWord, hasLetter } from "./tokens";
export type { ShorthandFormatError } from "./tokens";
export { buildWordIndex, createWordIndexBuilder } from "./word-index";
export type { WordIndex, WordIndexBuilder } from "./word-index";
export { createShorthandExpander, mergeShorthand } from "./expander";
export type { Expander, ShorthandEntry } from "./expander";
export { computeSuggestions } from "./suggest";
export type { SuggestInput, Suggestion, SuggestionKind } from "./suggest";
export { extractLearning } from "./learn";
