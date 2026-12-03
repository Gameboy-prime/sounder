/**
 * Learn_Progress_Store: the operator's lesson progress in localStorage under `sounder:v1:learn`
 * (settings-and-learn Requirement 28).
 *
 * A read that throws or finds damaged data starts from no progress; a write that throws keeps
 * the progress in memory and `persistence()` reports "memory-only", so the Lesson_List can say
 * that progress cannot be saved on this device. Never throws.
 */

import { resolveStorage } from "./guarded-storage";
import type { Persistence } from "./guarded-storage";
import {
  EMPTY_PROGRESS,
  LEARN_PROGRESS_KEY,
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

function readStored(storage: Storage | null, lengths: LessonLengths): LearnProgress {
  if (!storage) return EMPTY_PROGRESS;
  try {
    const raw = storage.getItem(LEARN_PROGRESS_KEY);
    return raw === null ? EMPTY_PROGRESS : migrateProgress(JSON.parse(raw), lengths);
  } catch {
    return EMPTY_PROGRESS;
  }
}

export function createLearnProgressStore(
  lengths: LessonLengths,
  storage?: Storage | null,
): LearnProgressStore {
  const resolved = resolveStorage(storage);
  let progress = readStored(resolved, lengths);
  let writeFailed = false;
  const listeners = new Set<() => void>();

  function commit(next: LearnProgress): void {
    progress = next;
    if (resolved) {
      try {
        resolved.setItem(LEARN_PROGRESS_KEY, serialiseProgress(next));
      } catch {
        writeFailed = true;
      }
    }
    for (const listener of [...listeners]) listener();
  }

  return {
    get: () => progress,
    savePosition: (lesson, position) => commit(withPosition(progress, lesson, position)),
    markFinished: (lesson) => commit(withFinished(progress, lesson)),
    reset: () => commit(EMPTY_PROGRESS),
    persistence: () => (resolved === null || writeFailed ? "memory-only" : "saved"),
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
