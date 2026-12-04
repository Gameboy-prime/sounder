/**
 * Expanders turn the current token into replacement text. The suggestion engine takes an
 * ordered list of them and puts their candidates first, in that order, so a sentence-level
 * expander can be appended later without changing the engine.
 *
 * Pure: no React, no DOM, no clock.
 */

interface ExpanderContext {
  readonly message: string;
  /** The current token as typed (completion mode only). */
  readonly token: string;
}

interface ExpansionCandidate {
  /** Replacement text for the current token. */
  readonly text: string;
}

export interface Expander {
  /** Stable id, carried on the Suggestion ("shorthand", later "sentence"). */
  readonly id: string;
  expand(context: ExpanderContext): readonly ExpansionCandidate[];
}

export type ShorthandEntry = readonly [key: string, expansion: string];

/** Operator entries win over built-in entries with the same key. Keys are lower-cased. */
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
