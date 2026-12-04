/**
 * Which first-session hints in Compose are done. A new operator is taught each next step once,
 * in the status line; this store remembers which steps have been taught.
 *
 * Stored as `{ version: 1, done: [...] }` under `sounder:v1:hints`, where `done` lists the
 * finished hints. A device with no record, a record in any shape this version does not know,
 * or damaged text reads as every hint done: a returning operator is never taught again by
 * mistake. A device that has never stored a hint record gets one when its first Welcome choice
 * is stored (all hints still to show), and "How it works" writes one again.
 *
 * A newer stored version is kept as it is and the visit runs in memory (see guarded-storage).
 */

import { createValueStore } from "./guarded-storage";
import type { Persistence } from "./guarded-storage";

export const HINT_KEY = "sounder:v1:hints";
const HINT_VERSION = 1;

export const HINT_IDS = ["letter", "word", "suggestions", "phrases"] as const;
export type HintId = (typeof HINT_IDS)[number];

/** For each hint, whether it is done. */
export type HintRecord = Readonly<Record<HintId, boolean>>;

export const ALL_DONE: HintRecord = { letter: true, word: true, suggestions: true, phrases: true };
export const NONE_DONE: HintRecord = {
  letter: false,
  word: false,
  suggestions: false,
  phrases: false,
};

export interface HintStore {
  get(): HintRecord;
  /** Marks these hints done and keeps the others as they are. */
  markDone(...ids: readonly HintId[]): void;
  /** Every hint to show again: for a new operator, and for "How it works". */
  startOver(): void;
  /** Forgets the record, which reads as every hint done (Reset everything). */
  clear(): void;
  persistence(): Persistence;
}

const isHintId = (value: unknown): value is HintId =>
  typeof value === "string" && (HINT_IDS as readonly string[]).includes(value);

/**
 * The record in a stored value of any version. Version 1 is the first shape; a later shape
 * adds its step here. Anything else, including a value from before this feature, is all done.
 */
function migrateHintRecord(value: unknown): HintRecord {
  if (typeof value !== "object" || value === null) return ALL_DONE;
  const { version, done } = value as { version?: unknown; done?: unknown };
  if (version !== HINT_VERSION || !Array.isArray(done)) return ALL_DONE;
  const finished = new Set<HintId>(done.filter(isHintId));
  return {
    letter: finished.has("letter"),
    word: finished.has("word"),
    suggestions: finished.has("suggestions"),
    phrases: finished.has("phrases"),
  };
}

/** Reads a raw stored string. Never throws. */
function parseHintRecord(raw: string): HintRecord {
  try {
    return migrateHintRecord(JSON.parse(raw));
  } catch {
    // Damaged text reads as every hint done, so nobody is taught the same step twice.
    return ALL_DONE;
  }
}

function serialiseHintRecord(record: HintRecord): string {
  return JSON.stringify({
    version: HINT_VERSION,
    done: HINT_IDS.filter((id) => record[id]),
  });
}

/** Pass a Storage, or null for memory only. Defaults to localStorage, falling back to memory. */
export function createHintStore(storage?: Storage | null): HintStore {
  const record = createValueStore<HintRecord>({
    key: HINT_KEY,
    version: HINT_VERSION,
    storage,
    empty: ALL_DONE,
    parse: parseHintRecord,
    serialise: serialiseHintRecord,
  });
  return {
    get: () => record.get(),
    markDone(...ids) {
      const current = record.get();
      record.set({ ...current, ...Object.fromEntries(ids.map((id) => [id, true])) });
    },
    startOver: () => record.set(NONE_DONE),
    clear: () => record.clear(),
    persistence: () => record.persistence(),
  };
}
