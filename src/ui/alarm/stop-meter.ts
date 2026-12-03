/**
 * Stop_Meter geometry: how far a press during the Alarm has filled toward the operator's
 * Effective_Long_Hold.
 *
 * Continuous: `fraction = clamp(elapsed / longHold, 0, 1)`, and `step` is null.
 * Stepped (Reduced_Motion, Requirement 21.3): the fill moves in `stopMeterSteps(longHold)` equal
 * steps. Step boundaries are at least 340 ms apart, so the stepped meter changes at most three
 * times in any second (Requirement 21.1). At the default long hold of 1,680 ms it shows quarters.
 *
 * Pure and total: non-finite or non-positive inputs give an empty meter, never NaN.
 */

export interface StopMeterReading {
  /** Fill from 0 to 1. */
  readonly fraction: number;
  /** The step reached (0 to steps) when stepped, or null for the continuous fill. */
  readonly step: number | null;
}

/** The shortest time between two changes of the stepped meter. */
export const STOP_METER_MIN_STEP_MS = 340;
/** The most steps the stepped meter shows. */
export const STOP_METER_MAX_STEPS = 4;

/** Number of steps of the stepped meter: `clamp(floor(longHoldMs / 340), 1, 4)`. */
export function stopMeterSteps(longHoldMs: number): number {
  if (!Number.isFinite(longHoldMs) || longHoldMs <= 0) return 1;
  return Math.min(
    STOP_METER_MAX_STEPS,
    Math.max(1, Math.floor(longHoldMs / STOP_METER_MIN_STEP_MS)),
  );
}

function clampedFraction(elapsedMs: number, longHoldMs: number): number {
  if (!Number.isFinite(longHoldMs) || longHoldMs <= 0 || Number.isNaN(elapsedMs)) return 0;
  const raw = elapsedMs / longHoldMs;
  if (raw <= 0) return 0;
  if (raw >= 1) return 1;
  return raw;
}

/** Continuous fill, or with reduced motion a stepped fill. Pure. */
export function stopMeterReading(
  elapsedMs: number,
  longHoldMs: number,
  reducedMotion: boolean,
): StopMeterReading {
  const fraction = clampedFraction(elapsedMs, longHoldMs);
  if (!reducedMotion) return { fraction, step: null };
  const steps = stopMeterSteps(longHoldMs);
  // floor(fraction × steps), counted against the boundaries k × longHold / steps in elapsed
  // time, so float rounding can never move a boundary or make the reading go backwards.
  let step = 0;
  if (fraction > 0) {
    for (let k = 1; k <= steps; k++) if (elapsedMs >= (k * longHoldMs) / steps) step = k;
  }
  return { fraction: step / steps, step };
}
