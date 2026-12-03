/**
 * Haptics: short vibration pulses for presses and committed letters (Requirement 18).
 *
 * A very short pulse on every switch down and a slightly longer one on every committed letter,
 * while the vibration setting is on. No pulse while the Alarm shows, and never more than three
 * in a second (the Pulse_Limiter). Timestamps come in as parameters from the injected Clock; the
 * browser is reached only through `VibrationApi`.
 */

import { allowPulse, recentPulses } from "./pulse-limiter";

export const PRESS_PULSE_MS = 10;
export const LETTER_PULSE_MS = 30;

/** The only part of `navigator.vibrate` Sounder uses. */
export interface VibrationApi {
  vibrate(ms: number): void;
}

export interface Haptics {
  /** A switch went down. */
  pressPulse(now: number): void;
  /** A letter was committed. */
  letterPulse(now: number): void;
  setEnabled(on: boolean): void;
  setAlarmActive(active: boolean): void;
}

export function createHaptics(api: VibrationApi | null): Haptics {
  let enabled = true;
  let alarmActive = false;
  let started: number[] = [];

  function pulse(ms: number, now: number): void {
    if (!api || !enabled || alarmActive) return;
    if (!allowPulse(started, now)) return;
    started = [...recentPulses(started, now), now];
    api.vibrate(ms);
  }

  return {
    pressPulse: (now) => pulse(PRESS_PULSE_MS, now),
    letterPulse: (now) => pulse(LETTER_PULSE_MS, now),
    setEnabled(on) {
      enabled = on;
    },
    setAlarmActive(active) {
      alarmActive = active;
    },
  };
}
