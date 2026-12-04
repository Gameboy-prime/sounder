/**
 * The one guarded path between every store and localStorage.
 *
 * - A stored version newer than the store's own freezes the store for the session: it starts
 *   from its defaults and never writes, so the newer value survives a visit from an older app.
 *   Zustand 5 would otherwise call `migrate` for the newer version and write the result back.
 * - A `getItem` that throws reads as "nothing stored"; a `setItem` that throws records a failed
 *   write. Either way the value stays in memory and the store reports "memory-only".
 * - Malformed JSON reads as nothing stored, so the store starts from its defaults.
 *
 * `guardedStorage` serves the Zustand `persist` stores (settings, phrases, vocabulary);
 * `createValueStore` gives the small single-value stores the same guard.
 *
 * No React, no import from src/ui.
 */

import type { StateStorage } from "zustand/middleware";

/** Whether a store's value reaches localStorage, or lives only for this page. */
export type Persistence = "saved" | "memory-only";

/** A Zustand `StateStorage` whose calls answer at once, as localStorage does. */
export interface SyncStateStorage extends StateStorage {
  getItem(name: string): string | null;
  setItem(name: string, value: string): void;
  removeItem(name: string): void;
}

export interface GuardFlags {
  /** A newer stored version was seen; never write. */
  frozen: boolean;
  /** A read threw. */
  readFailed: boolean;
  /** A write threw. */
  writeFailed: boolean;
}

export function newGuardFlags(): GuardFlags {
  return { frozen: false, readFailed: false, writeFailed: false };
}

/** True when `raw` is JSON with a numeric `version` newer than `version`. */
function isNewerVersion(raw: string, version: number): boolean {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return false;
    const stored = (parsed as { version?: unknown }).version;
    return typeof stored === "number" && stored > version;
  } catch {
    // Not JSON, so not a newer version of anything; the caller reads it as nothing stored.
    return false;
  }
}

function isJson(raw: string): boolean {
  try {
    JSON.parse(raw);
    return true;
  } catch {
    // Malformed text is treated as nothing stored, so the store starts from its defaults.
    return false;
  }
}

/** Wraps a Storage so a newer version is never overwritten and a throwing call degrades to memory. */
export function guardedStorage(
  storage: Storage,
  version: number,
  flags: GuardFlags,
): SyncStateStorage {
  return {
    getItem(name) {
      let raw: string | null;
      try {
        raw = storage.getItem(name);
      } catch {
        // Blocked storage: read as nothing stored; `persistence()` reports memory-only.
        flags.readFailed = true;
        return null;
      }
      if (raw === null) return null;
      if (isNewerVersion(raw, version)) {
        flags.frozen = true;
        return null;
      }
      return isJson(raw) ? raw : null;
    },
    setItem(name, value) {
      if (flags.frozen) return;
      try {
        storage.setItem(name, value);
      } catch {
        // Full or blocked: the value stays in memory; `persistence()` reports memory-only.
        flags.writeFailed = true;
      }
    },
    removeItem(name) {
      if (flags.frozen) return;
      try {
        storage.removeItem(name);
      } catch {
        // Blocked: the in-memory value is already gone; `persistence()` reports memory-only.
        flags.writeFailed = true;
      }
    },
  };
}

/** A storage that keeps nothing, used when there is no localStorage at all. */
export const NO_STORAGE: SyncStateStorage = {
  getItem: () => null,
  setItem: () => undefined,
  removeItem: () => undefined,
};

/** The given storage, or localStorage when none is given, or null where there is none. */
export function resolveStorage(storage: Storage | null | undefined): Storage | null {
  if (storage !== undefined) return storage;
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    // Some private modes throw on any access to localStorage: keep everything in memory.
    return null;
  }
}

export function persistenceOf(storage: Storage | null, flags: GuardFlags): Persistence {
  return storage === null || flags.frozen || flags.readFailed || flags.writeFailed
    ? "memory-only"
    : "saved";
}

/** One stored value, read through the guard. */
export interface ValueStore<T> {
  get(): T;
  set(next: T): void;
  /** Back to the empty value, removing the stored one. */
  clear(): void;
  persistence(): Persistence;
}

export interface ValueStoreOptions<T> {
  readonly key: string;
  /** The store's own shape version; a newer stored version freezes the store. */
  readonly version: number;
  /** Pass a Storage, or null for memory only. Defaults to localStorage, falling back to memory. */
  readonly storage?: Storage | null;
  readonly empty: T;
  /** The value in a stored string the guard has let through. Migrates, sanitises, never throws. */
  parse(raw: string): T;
  serialise(value: T): string;
}

/**
 * A single-value store on the same guard as the Zustand stores. Reads go through to storage
 * until this page sets or clears the value; from then on this page's value wins, so a value
 * that could not be saved still holds until the page closes.
 */
export function createValueStore<T>(options: ValueStoreOptions<T>): ValueStore<T> {
  const resolved = resolveStorage(options.storage);
  const flags = newGuardFlags();
  const guarded = resolved ? guardedStorage(resolved, options.version, flags) : NO_STORAGE;
  let written: { readonly current: T } | null = null;
  // Look once before any write, so a newer stored version freezes the store even when this
  // page sets the value before it ever reads it.
  guarded.getItem(options.key);

  return {
    get() {
      if (written) return written.current;
      const raw = guarded.getItem(options.key);
      return raw === null ? options.empty : options.parse(raw);
    },
    set(next) {
      written = { current: next };
      guarded.setItem(options.key, options.serialise(next));
    },
    clear() {
      written = { current: options.empty };
      guarded.removeItem(options.key);
    },
    persistence: () => persistenceOf(resolved, flags),
  };
}
