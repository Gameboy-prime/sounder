/**
 * What a spoken message teaches: its words and the adjacent word pairs within a sentence.
 *
 * Pure: no React, no DOM, no clock.
 */

import { endsSentence, hasLetter, normaliseWord } from "./tokens";

export interface Learning {
  /** Each kept word once per occurrence, in order. */
  readonly words: readonly string[];
  /** Adjacent kept words within one sentence, in order. */
  readonly pairs: readonly (readonly [string, string])[];
}

export function extractLearning(spokenText: string): Learning {
  const words: string[] = [];
  const pairs: (readonly [string, string])[] = [];
  let previous: string | null = null;
  for (const raw of spokenText.split(/\s+/)) {
    if (raw === "") continue;
    const word = normaliseWord(raw);
    if (!hasLetter(word)) {
      // A token with no letter (a number, a lone mark) is skipped and breaks the chain.
      previous = null;
      continue;
    }
    words.push(word);
    if (previous !== null) pairs.push([previous, word]);
    previous = endsSentence(raw) ? null : word;
  }
  return { words, pairs };
}
