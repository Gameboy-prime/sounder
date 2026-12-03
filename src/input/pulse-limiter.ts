/**
 * Pulse_Limiter: the rate rule for vibration pulses (Requirement 18.6). Nothing flashes, or
 * buzzes, more than three times a second (one-switch.md).
 *
 * Pure: the caller passes the start times of the pulses already let through and the time of the
 * new request, both from the injected Clock.
 */

export const MAX_PULSES_PER_WINDOW = 3;
export const PULSE_WINDOW_MS = 1000;

/** True when a pulse at `now` keeps every 1000 ms window at three pulses or fewer. */
export function allowPulse(started: readonly number[], now: number): boolean {
  const recent = started.filter((time) => now - time < PULSE_WINDOW_MS);
  return recent.length < MAX_PULSES_PER_WINDOW;
}

/** The start times still inside the window at `now`, so the caller's list stays short. */
export function recentPulses(started: readonly number[], now: number): number[] {
  return started.filter((time) => now - time < PULSE_WINDOW_MS);
}
