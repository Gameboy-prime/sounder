/**
 * Vocabulary store: Zustand with the persist middleware, through the same guarded storage as
 * the settings and phrases stores.
 *
 * Stored in localStorage under `sounder:v1:vocabulary`. Anything read back passes through the
 * rules' sanitiser. A newer stored version is never overwritten, and when storage is missing or
 * throws, the store keeps working in memory and `persistence()` says so. The operator's own
 * words are the data most worth protecting.
 *
 * The vocabulary rules (learning, limits, shorthand checks) live in src/compose beside the
 * word rules they share, and come in as `rules`, so this layer never imports that one.
 * Only `learnFromSpoken` and `clearLearned` change the learned words and pairs.
 */

import { createJSONStorage, persist } from "zustand/middleware";
import { createStore } from "zustand/vanilla";
import {
  NO_STORAGE,
  guardedStorage,
  newGuardFlags,
  persistenceOf,
  resolveStorage,
} from "./guarded-storage";
import type { Persistence } from "./guarded-storage";

export const VOCABULARY_KEY = "sounder:v1:vocabulary";
const VOCABULARY_VERSION = 1;

interface VocabularyView {
  readonly learned: ReadonlyMap<string, number>;
  readonly pairs: ReadonlyMap<string, ReadonlyMap<string, number>>;
  readonly operatorShorthand: readonly (readonly [string, string])[];
  /** Increments on every change; used as a memo key. */
  readonly revision: number;
}

/** How the vocabulary changes, from src/compose. `Data` is the stored JSON shape. */
export interface VocabularyRules<State, Data, ShorthandError extends string> {
  readonly empty: State;
  /** A valid state from any stored value. Never throws. */
  sanitise(value: unknown): State;
  serialise(state: State): Data;
  learn(state: State, spokenText: string): State;
  clearLearned(state: State): State;
  hasLearned(state: State): boolean;
  addShorthand(
    state: State,
    key: string,
    expansion: string,
  ): { ok: true; state: State } | { ok: false; error: ShorthandError };
  removeShorthand(state: State, key: string): State;
  counts(state: State): Omit<VocabularyView, "revision">;
}

export interface VocabularyStore<ShorthandError extends string = string> {
  getView(): VocabularyView;
  learnFromSpoken(text: string): void;
  clearLearned(): void;
  addShorthand(key: string, expansion: string): { ok: true } | { ok: false; error: ShorthandError };
  removeShorthand(key: string): void;
  listShorthand(): readonly (readonly [string, string])[];
  persistence(): Persistence;
  subscribe(listener: () => void): () => void;
}

/** Builds the store. Pass `storage` to use something other than localStorage, or null for memory only. */
export function createVocabularyStore<State, Data, ShorthandError extends string>(
  rules: VocabularyRules<State, Data, ShorthandError>,
  storage?: Storage | null,
): VocabularyStore<ShorthandError> {
  const resolved = resolveStorage(storage);
  const flags = newGuardFlags();
  const guarded = resolved ? guardedStorage(resolved, VOCABULARY_VERSION, flags) : NO_STORAGE;
  const sanitise = (value: unknown) => rules.serialise(rules.sanitise(value));

  const store = createStore<Data>()(
    persist((): Data => rules.serialise(rules.empty), {
      name: VOCABULARY_KEY,
      version: VOCABULARY_VERSION,
      storage: createJSONStorage<Data>(() => guarded),
      // Version 1 is the first shape. A later shape change adds its step here, before sanitising.
      migrate: (persisted) => sanitise(persisted),
      merge: (persisted) => sanitise(persisted),
    }),
  );

  let state: State = rules.sanitise(store.getState());
  let revision = 0;
  let view: VocabularyView | null = null;
  const listeners = new Set<() => void>();

  function commit(next: State): void {
    if (next === state) return;
    state = next;
    revision++;
    view = null;
    store.setState(rules.serialise(next), true);
    for (const listener of [...listeners]) listener();
  }

  function getView(): VocabularyView {
    view ??= { ...rules.counts(state), revision };
    return view;
  }

  return {
    getView,
    learnFromSpoken(text) {
      commit(rules.learn(state, text));
    },
    clearLearned() {
      // Clearing nothing still bumps the revision, so callers recompute.
      commit(rules.hasLearned(state) ? rules.clearLearned(state) : { ...state });
    },
    addShorthand(key, expansion) {
      const result = rules.addShorthand(state, key, expansion);
      if (!result.ok) return { ok: false, error: result.error };
      commit(result.state);
      return { ok: true };
    },
    removeShorthand(key) {
      commit(rules.removeShorthand(state, key));
    },
    listShorthand: () => getView().operatorShorthand,
    persistence: () => persistenceOf(resolved, flags),
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
