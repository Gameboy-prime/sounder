/**
 * The learn progress store: the operator's lesson progress in localStorage under
 * `sounder:v1:learn`.
 *
 * A read that fails or finds damaged data starts from no progress; a write that fails keeps
 * the progress in memory and `persistence()` reports "memory-only", so the lesson list can say
 * that progress cannot be saved on this device. Never throws.
 */

import { createValueStore } from "./guarded-storage";
import type { Persistence } from "./guarded-storage";
import {
  EMPTY_PROGRESS,
  LEARN_PROGRESS_KEY,
  LEARN_PROGRESS_VERSION,
  migrateProgress,
  serialiseProgress,
  withFinished,
  withPosition,
} from "./learn-progress";
import type { LearnProgress, LessonLengths } from "./learn-progress";

export interface LearnProgressStore {
  get(): LearnProgress;
  savePosition(lesson: number, position: number): void;
  markFinished(lesson: number): void;
  /** Forgets all progress (Reset everything). */
  reset(): void;
  persistence(): Persistence;
  subscribe(listener: () => void): () => void;
}

export function createLearnProgressStore(
  lengths: LessonLengths,
  storage?: Storage | null,
): LearnProgressStore {
  const stored = createValueStore<LearnProgress>({
    key: LEARN_PROGRESS_KEY,
    version: LEARN_PROGRESS_VERSION,
    storage,
    empty: EMPTY_PROGRESS,
    // The guard only lets valid JSON through, and the migration accepts any value.
    parse: (raw) => migrateProgress(JSON.parse(raw), lengths),
    serialise: serialiseProgress,
  });
  // Read once, so every screen sees the same progress object until it changes.
  let progress = stored.get();
  const listeners = new Set<() => void>();

  function commit(next: LearnProgress): void {
    progress = next;
    stored.set(next);
    for (const listener of [...listeners]) listener();
  }

  return {
    get: () => progress,
    savePosition: (lesson, position) => commit(withPosition(progress, lesson, position)),
    markFinished: (lesson) => commit(withFinished(progress, lesson)),
    reset: () => commit(EMPTY_PROGRESS),
    persistence: () => stored.persistence(),
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
