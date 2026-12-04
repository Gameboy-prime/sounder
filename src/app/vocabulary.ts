/**
 * The operator's vocabulary: the persisted store from src/state following the vocabulary
 * rules from src/compose. The app is the one layer that may join the two.
 */

import { createVocabularyRules } from "../compose";
import type { ShorthandFormatError } from "../compose";
import { createVocabularyStore } from "../state";
import type { VocabularyStore } from "../state";

/** Pass a Storage, or null for memory only. Defaults to localStorage, falling back to memory. */
export function createVocabulary(storage?: Storage | null): VocabularyStore<ShorthandFormatError> {
  return createVocabularyStore(createVocabularyRules(), storage);
}
