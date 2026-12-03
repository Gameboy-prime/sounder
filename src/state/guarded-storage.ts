/**
 * Guarded storage for the Zustand `persist` stores (phrases, settings).
 *
 * - A stored version newer than the store's own freezes the store for the session: it starts
 *   from its defaults and never writes, so the newer value survives a visit from an older app.
 *   Zustand 5 would otherwise call `migrate` for the newer version and write the result back.
 * - A `getItem` that throws reads as "nothing stored"; a `setItem` that throws records a failed
 *   write. Either way the value stays in memory and the store reports "memory-only".
 * - Malformed JSON reads as nothing stored, so the store starts from its defaults.
 *
 * No React, no import from src/ui.
 */

import type { StateStorage } from "zustand/middleware";

/** Whether a store's value reaches localStorage, or lives only for this page. */
export type Persistence = "saved" | "memory-only";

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
export function guardedStorage(storage: Storage, version: number, flags: GuardFlags): StateStorage {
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
export const NO_STORAGE: StateStorage = {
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
    return null;
  }
}

export function persistenceOf(storage: Storage | null, flags: GuardFlags): Persistence {
  return storage === null || flags.frozen || flags.readFailed || flags.writeFailed
    ? "memory-only"
    : "saved";
}
