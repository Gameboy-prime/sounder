/**
 * Vocabulary store: Zustand with the persist middleware, following settings-store.ts.
 *
 * Stored in localStorage under `sounder:v1:vocabulary` as canonical tuple arrays. Anything
 * read back passes through `sanitiseVocabulary`. When storage is missing or throws, the
 * store keeps working in memory for the session.
 *
 * Only `learnFromSpoken` and `clearLearned` change the learned words and pairs.
 * No React, no import from src/ui, no network.
 */

import { createJSONStorage, persist } from "zustand/middleware";
import type { StateStorage } from "zustand/middleware";
import { createStore } from "zustand/vanilla";
import type { ShorthandFormatError } from "../compose/suggest/tokens";
import {
  DEFAULT_LIMITS,
  EMPTY_VOCABULARY,
  VOCABULARY_KEY,
  VOCABULARY_VERSION,
  addShorthandEntry,
  clearLearned,
  learnFromText,
  removeShorthandEntry,
  sanitiseVocabulary,
  serialiseVocabulary,
} from "./vocabulary";
import type { VocabularyData, VocabularyLimits, VocabularyState } from "./vocabulary";

export interface VocabularyView {
  readonly learned: ReadonlyMap<string, number>;
  readonly pairs: ReadonlyMap<string, ReadonlyMap<string, number>>;
  readonly operatorShorthand: readonly (readonly [string, string])[];
  /** Increments on every change; used as a memo key. */
  readonly revision: number;
}

export interface VocabularyStore {
  getView(): VocabularyView;
  learnFromSpoken(text: string): void;
  clearLearned(): void;
  addShorthand(
    key: string,
    expansion: string,
  ): { ok: true } | { ok: false; error: ShorthandFormatError };
  removeShorthand(key: string): void;
  listShorthand(): readonly (readonly [string, string])[];
  subscribe(listener: () => void): () => void;
}

/** Wraps a Storage so a throwing call (private mode, quota) degrades to "nothing stored". */
function safeStorage(storage: Storage): StateStorage {
  return {
    getItem(name) {
      try {
        return storage.getItem(name);
      } catch {
        return null;
      }
    },
    setItem(name, value) {
      try {
        storage.setItem(name, value);
      } catch {
        // Not saved; the session keeps its vocabulary in memory.
      }
    },
    removeItem(name) {
      try {
        storage.removeItem(name);
      } catch {
        // Nothing to do.
      }
    },
  };
}

function resolveStorage(storage: Storage | null | undefined): Storage | null {
  if (storage !== undefined) return storage;
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

/** Builds the store. Pass `storage` to use something other than localStorage, or null for memory only. */
export function createVocabularyStore(
  storage?: Storage | null,
  limits: VocabularyLimits = DEFAULT_LIMITS,
): VocabularyStore {
  const resolved = resolveStorage(storage);
  const sanitise = (value: unknown) => serialiseVocabulary(sanitiseVocabulary(value, limits));

  const store = createStore<VocabularyData>()(
    persist((): VocabularyData => serialiseVocabulary(EMPTY_VOCABULARY), {
      name: VOCABULARY_KEY,
      version: VOCABULARY_VERSION,
      storage: resolved
        ? createJSONStorage<VocabularyData>(() => safeStorage(resolved))
        : undefined,
      partialize: (state) => ({
        words: state.words,
        pairs: state.pairs,
        shorthand: state.shorthand,
        tick: state.tick,
      }),
      // Version 1 is the first shape. A later shape change adds its step here, before sanitising.
      migrate: (persisted) => sanitise(persisted),
      merge: (persisted) => sanitise(persisted),
    }),
  );

  let state: VocabularyState = sanitiseVocabulary(store.getState(), limits);
  let revision = 0;
  let view: VocabularyView | null = null;
  const listeners = new Set<() => void>();

  function commit(next: VocabularyState): void {
    if (next === state) return;
    state = next;
    revision++;
    view = null;
    store.setState(serialiseVocabulary(next), true);
    for (const listener of [...listeners]) listener();
  }

  function listShorthand(): readonly (readonly [string, string])[] {
    return serialiseVocabulary({ ...EMPTY_VOCABULARY, shorthand: state.shorthand }).shorthand;
  }

  return {
    getView() {
      if (view) return view;
      const learned = new Map<string, number>();
      for (const [word, e] of state.words) learned.set(word, e.count);
      const pairs = new Map<string, Map<string, number>>();
      for (const [first, inner] of state.pairs) {
        pairs.set(first, new Map([...inner].map(([second, e]) => [second, e.count])));
      }
      view = { learned, pairs, operatorShorthand: listShorthand(), revision };
      return view;
    },
    learnFromSpoken(text) {
      commit(learnFromText(state, text, limits));
    },
    clearLearned() {
      if (state.words.size === 0 && state.pairs.size === 0) {
        // Still a change of intent; bump the revision so callers recompute.
        commit({ ...state });
        return;
      }
      commit(clearLearned(state));
    },
    addShorthand(key, expansion) {
      const result = addShorthandEntry(state, key, expansion);
      if (!result.ok) return { ok: false, error: result.error };
      commit(result.state);
      return { ok: true };
    },
    removeShorthand(key) {
      commit(removeShorthandEntry(state, key));
    },
    listShorthand,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
