/**
 * The "Ready offline" seen flag: whether the operator has already been shown that Sounder
 * works offline on this device, so the note appears once (offline-and-deploy Requirement 5.6).
 *
 * Stored as the string "1" under `sounder:v1:offline-ready-seen`. Any other value, including a
 * damaged one, reads as not seen. If localStorage is missing or throws, the flag is kept in
 * memory for this page load. The flag has no shape, so it needs no migration.
 */

export const OFFLINE_READY_SEEN_KEY = "sounder:v1:offline-ready-seen";
const SEEN_VALUE = "1";

export interface OfflineNoteStore {
  hasSeen(): boolean;
  markSeen(): void;
}

function resolveStorage(storage: Storage | null | undefined): Storage | null {
  if (storage !== undefined) return storage;
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

/** Pass a Storage, or null for memory only. Defaults to localStorage, falling back to memory. */
export function createOfflineNoteStore(storage?: Storage | null): OfflineNoteStore {
  const resolved = resolveStorage(storage);
  let seenInMemory = false;
  return {
    hasSeen() {
      if (seenInMemory) return true;
      if (!resolved) return false;
      try {
        return resolved.getItem(OFFLINE_READY_SEEN_KEY) === SEEN_VALUE;
      } catch {
        return false;
      }
    },
    markSeen() {
      seenInMemory = true;
      if (!resolved) return;
      try {
        resolved.setItem(OFFLINE_READY_SEEN_KEY, SEEN_VALUE);
      } catch {
        // Storage full or blocked: the in-memory flag keeps the note to once per page load.
      }
    },
  };
}
