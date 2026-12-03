/**
 * Learn_Progress: the finished Lessons and the position in the Lesson in progress
 * (settings-and-learn Requirement 28).
 *
 * The lesson lengths are passed in by the caller, so this module knows nothing about lesson
 * content. Reading sanitises: unknown lessons and positions outside their lesson are dropped and
 * the rest is kept. Pure: no storage, no clock.
 */

export const LEARN_PROGRESS_KEY = "sounder:v1:learn";
export const LEARN_PROGRESS_VERSION = 1;

export interface LearnProgress {
  /** Lesson numbers, rising, no repeats. */
  readonly finished: readonly number[];
  readonly inProgress: { readonly lesson: number; readonly position: number } | null;
}

/** Each lesson number and how many targets it has. */
export type LessonLengths = ReadonlyMap<number, number>;

export const EMPTY_PROGRESS: LearnProgress = { finished: [], inProgress: null };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Valid progress from any value: unknown lessons and out-of-range positions are dropped. */
export function sanitiseProgress(value: unknown, lengths: LessonLengths): LearnProgress {
  if (!isRecord(value)) return EMPTY_PROGRESS;
  const finishedRaw = Array.isArray(value["finished"]) ? value["finished"] : [];
  const finished = [...lengths.keys()]
    .filter((lesson) => finishedRaw.includes(lesson))
    .sort((a, b) => a - b);
  const raw = value["inProgress"];
  let inProgress: LearnProgress["inProgress"] = null;
  if (isRecord(raw)) {
    const { lesson, position } = raw;
    const length = typeof lesson === "number" ? lengths.get(lesson) : undefined;
    if (
      typeof lesson === "number" &&
      length !== undefined &&
      Number.isInteger(position) &&
      typeof position === "number" &&
      position >= 0 &&
      position < length
    ) {
      inProgress = { lesson, position };
    }
  }
  return { finished, inProgress };
}

/**
 * Progress from a stored value of any version. Version 1 is the first shape; a later shape adds
 * its step here. An unknown version reads as no progress.
 */
export function migrateProgress(stored: unknown, lengths: LessonLengths): LearnProgress {
  if (!isRecord(stored) || stored["version"] !== LEARN_PROGRESS_VERSION) return EMPTY_PROGRESS;
  return sanitiseProgress(stored["progress"], lengths);
}

export function serialiseProgress(progress: LearnProgress): string {
  return JSON.stringify({ version: LEARN_PROGRESS_VERSION, progress });
}

/** The operator stopped (or moved on) at `position` in `lesson`. */
export function withPosition(
  progress: LearnProgress,
  lesson: number,
  position: number,
): LearnProgress {
  return { ...progress, inProgress: { lesson, position } };
}

/** The lesson is finished: it gets its stamp and is no longer in progress. */
export function withFinished(progress: LearnProgress, lesson: number): LearnProgress {
  const finished = [...new Set([...progress.finished, lesson])].sort((a, b) => a - b);
  const inProgress = progress.inProgress?.lesson === lesson ? null : progress.inProgress;
  return { finished, inProgress };
}
