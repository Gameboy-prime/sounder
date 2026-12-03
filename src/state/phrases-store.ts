/**
 * Phrases_Store: the operator's Phrase_List, persisted with Zustand's `persist` middleware,
 * following vocabulary-store.ts.
 *
 * Stored in localStorage under `sounder:v1:phrases` as `{ state: { phrases }, version: 1 }`.
 * Anything read back passes through `parsePhrases`, so a damaged value is repaired, never trusted.
 *
 * The storage is wrapped by `guardedStorage` (guarded-storage.ts): a newer stored version freezes
 * the store for the session (design D4, Requirement 12.7), and a read or write that throws keeps
 * the list in memory with `persistence()` reporting "memory-only" (Requirement 12.8).
 *
 * No React, no import from src/ui, no network, no clock.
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
import {
  PHRASES_KEY,
  PHRASES_VERSION,
  addPhrase,
  deletePhrase,
  migratePhrases,
  movePhraseUp,
  parsePhrases,
  restoreDefaultPhrases,
  serialisePhrases,
} from "./phrases";
import type { AddResult, PhraseList, PhrasesData } from "./phrases";

export type PhrasesPersistence = Persistence;

export interface PhrasesStore {
  getPhrases(): PhraseList;
  add(text: string): AddResult;
  moveUp(index: number): void;
  remove(index: number): void;
  restoreDefaults(): void;
  /** "memory-only" after any failed read or write, after a newer stored version, or with no storage. */
  persistence(): PhrasesPersistence;
  subscribe(listener: () => void): () => void;
}

/** Builds the store. Pass `storage` to use something other than localStorage, or null for memory only. */
export function createPhrasesStore(storage?: Storage | null): PhrasesStore {
  const resolved = resolveStorage(storage);
  const flags = newGuardFlags();
  const backing = resolved ? guardedStorage(resolved, PHRASES_VERSION, flags) : NO_STORAGE;

  const store = createStore<PhrasesData>()(
    persist((): PhrasesData => ({ phrases: restoreDefaultPhrases() }), {
      name: PHRASES_KEY,
      version: PHRASES_VERSION,
      storage: createJSONStorage<PhrasesData>(() => backing),
      partialize: (state) => serialisePhrases(state.phrases),
      migrate: (persisted, version) => ({ phrases: migratePhrases(persisted, version) }),
      merge: (persisted) => ({ phrases: parsePhrases(persisted) }),
    }),
  );

  const listeners = new Set<() => void>();

  function persistence(): PhrasesPersistence {
    return persistenceOf(resolved, flags);
  }

  function notify(): void {
    for (const listener of [...listeners]) listener();
  }

  /**
   * Stores `next` when it is a different list object, and notifies. `persistence()` can only
   * change during that write (reads happen once, before anyone subscribes), so the same
   * notification also reports a persistence change.
   */
  function commit(next: PhraseList): void {
    if (next === store.getState().phrases) return;
    store.setState({ phrases: next }, true);
    notify();
  }

  return {
    getPhrases: () => store.getState().phrases,
    add(text) {
      const result = addPhrase(store.getState().phrases, text);
      if (result.ok) commit(result.list);
      return result;
    },
    moveUp(index) {
      commit(movePhraseUp(store.getState().phrases, index));
    },
    remove(index) {
      commit(deletePhrase(store.getState().phrases, index));
    },
    restoreDefaults() {
      commit(restoreDefaultPhrases());
    },
    persistence,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
