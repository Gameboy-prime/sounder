/**
 * Phrases_Store: the operator's Phrase_List, persisted with Zustand's `persist` middleware,
 * following vocabulary-store.ts.
 *
 * Stored in localStorage under `sounder:v1:phrases` as `{ state: { phrases }, version: 1 }`.
 * Anything read back passes through `parsePhrases`, so a damaged value is repaired, never trusted.
 *
 * The storage is wrapped by `guardedStorage`:
 * - A stored version newer than PHRASES_VERSION freezes the store for the session: it starts from
 *   the Default_Phrases and never writes, so the newer value survives (design D4, Requirement 12.7).
 *   Zustand 5 would otherwise call `migrate` for the newer version and write the result back.
 * - A `getItem` that throws reads as "nothing stored"; a `setItem` that throws records a failed
 *   write. Either way the list stays in memory and `persistence()` reports "memory-only"
 *   (Requirement 12.8).
 *
 * No React, no import from src/ui, no network, no clock.
 */

import { createJSONStorage, persist } from "zustand/middleware";
import type { StateStorage } from "zustand/middleware";
import { createStore } from "zustand/vanilla";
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

export type PhrasesPersistence = "saved" | "memory-only";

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

interface GuardFlags {
  /** A newer stored version was seen; never write. */
  frozen: boolean;
  /** A read threw. */
  readFailed: boolean;
  /** A write threw. */
  writeFailed: boolean;
}

/** True when `raw` is JSON with a numeric `version` newer than this app knows. */
function isNewerVersion(raw: string): boolean {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return false;
    const version = (parsed as { version?: unknown }).version;
    return typeof version === "number" && version > PHRASES_VERSION;
  } catch {
    return false;
  }
}

function isJson(raw: string): boolean {
  try {
    JSON.parse(raw);
    return true;
  } catch {
    return false;
  }
}

/** Wraps a Storage so a newer version is never overwritten and a throwing call degrades to memory. */
function guardedStorage(storage: Storage, flags: GuardFlags): StateStorage {
  return {
    getItem(name) {
      let raw: string | null;
      try {
        raw = storage.getItem(name);
      } catch {
        flags.readFailed = true;
        return null;
      }
      if (raw === null) return null;
      if (isNewerVersion(raw)) {
        flags.frozen = true;
        return null;
      }
      // Malformed JSON reads as nothing stored, so the store starts from the Default_Phrases.
      return isJson(raw) ? raw : null;
    },
    setItem(name, value) {
      if (flags.frozen) return;
      try {
        storage.setItem(name, value);
      } catch {
        flags.writeFailed = true;
      }
    },
    removeItem(name) {
      if (flags.frozen) return;
      try {
        storage.removeItem(name);
      } catch {
        flags.writeFailed = true;
      }
    },
  };
}

/** A storage that keeps nothing, used when there is no localStorage at all. */
const NO_STORAGE: StateStorage = {
  getItem: () => null,
  setItem: () => undefined,
  removeItem: () => undefined,
};

function resolveStorage(storage: Storage | null | undefined): Storage | null {
  if (storage !== undefined) return storage;
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

/** Builds the store. Pass `storage` to use something other than localStorage, or null for memory only. */
export function createPhrasesStore(storage?: Storage | null): PhrasesStore {
  const resolved = resolveStorage(storage);
  const flags: GuardFlags = { frozen: false, readFailed: false, writeFailed: false };
  const backing = resolved ? guardedStorage(resolved, flags) : NO_STORAGE;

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
    return resolved === null || flags.frozen || flags.readFailed || flags.writeFailed ? "memory-only" : "saved";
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
