/**
 * The "Ready offline" seen flag: whether the operator has already been shown that Sounder
 * works offline on this device, so the note appears once.
 *
 * Stored as the string "1" under `sounder:v1:offline-ready-seen`. Any other value, including a
 * damaged one, reads as not seen. Where the device cannot save it, the flag holds for this page
 * load and `persistence()` says so. The flag has no shape, so it needs no migration.
 */

import { createValueStore } from "./guarded-storage";
import type { Persistence } from "./guarded-storage";

export const OFFLINE_READY_SEEN_KEY = "sounder:v1:offline-ready-seen";
const SEEN_VALUE = "1";

export interface OfflineNoteStore {
  hasSeen(): boolean;
  markSeen(): void;
  persistence(): Persistence;
}

/** Pass a Storage, or null for memory only. Defaults to localStorage, falling back to memory. */
export function createOfflineNoteStore(storage?: Storage | null): OfflineNoteStore {
  const seen = createValueStore({
    key: OFFLINE_READY_SEEN_KEY,
    // The flag is a bare "1", never an object with a version, so no stored value is newer.
    version: 1,
    storage,
    empty: false,
    parse: (raw) => raw === SEEN_VALUE,
    serialise: () => SEEN_VALUE,
  });
  return {
    hasSeen: () => seen.get(),
    markSeen: () => seen.set(true),
    persistence: () => seen.persistence(),
  };
}
