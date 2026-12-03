/**
 * Expanders turn the Current_Token into replacement text. The Suggest_Engine takes an
 * ordered list of them and puts their candidates first, in that order, so a sentence-level
 * expander can be appended later without changing the engine.
 *
 * Pure: no React, no DOM, no clock.
 */

export interface ExpanderContext {
  readonly message: string;
  /** The Current_Token as typed (Completion_Mode only). */
  readonly token: string;
}

export interface ExpansionCandidate {
  /** Replacement text for the Current_Token. */
  readonly text: string;
}

export interface Expander {
  /** Stable id, carried on the Suggestion ("shorthand", later "sentence"). */
  readonly id: string;
  expand(context: ExpanderContext): readonly ExpansionCandidate[];
}

export type ShorthandEntry = readonly [key: string, expansion: string];

/** Operator entries win over built-in entries with the same key (Requirement 4.3). Keys are lower-cased. */
export function mergeShorthand(
  builtIn: readonly ShorthandEntry[],
  operator: readonly ShorthandEntry[],
): ReadonlyMap<string, string> {
  const merged = new Map<string, string>();
  for (const [key, expansion] of builtIn) merged.set(key.toLowerCase(), expansion);
  for (const [key, expansion] of operator) merged.set(key.toLowerCase(), expansion);
  return merged;
}

const NONE: readonly ExpansionCandidate[] = [];

/** Returns the expansion of the lower-cased token, or nothing. */
export function createShorthandExpander(dictionary: ReadonlyMap<string, string>): Expander {
  return {
    id: "shorthand",
    expand({ token }) {
      const expansion = dictionary.get(token.toLowerCase());
      return expansion === undefined ? NONE : [{ text: expansion }];
    },
  };
}
