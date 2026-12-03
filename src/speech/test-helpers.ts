/**
 * Fakes for the speech layer, shared by controller and component tests. Never imported by
 * production code.
 */

import type { AlarmSoundStatus, SoundService } from "./types";

export interface SoundCalls extends SoundService {
  /** Every call in order, by name ("startSidetone", "startAlarm", "mode:off", ...). */
  readonly calls: string[];
  /** Sets the reported Alarm_Sound_Status and notifies subscribers, as the real service would. */
  setAlarmStatus(status: AlarmSoundStatus | null): void;
}

/**
 * A recording Sound_Service. `startAlarm` reports `playing` and `stopAlarm` reports `null`,
 * like the real service with a running context; tests change the status with `setAlarmStatus`.
 * A second `startAlarm` while the alarm sounds is recorded but changes nothing.
 */
export function createFakeSound(): SoundCalls {
  const calls: string[] = [];
  const record = (name: string) => () => void calls.push(name);
  const listeners = new Set<(status: AlarmSoundStatus | null) => void>();
  let status: AlarmSoundStatus | null = null;
  let alarmOn = false;
  function setAlarmStatus(next: AlarmSoundStatus | null): void {
    if (next === status) return;
    status = next;
    for (const listener of [...listeners]) listener(next);
  }
  return {
    calls,
    ensureRunning: record("ensureRunning"),
    setMode: (mode) => void calls.push(`mode:${mode}`),
    startSidetone: record("startSidetone"),
    stopSidetone: record("stopSidetone"),
    playSounderDown: record("sounderDown"),
    playSounderUp: record("sounderUp"),
    playLetterCommitted: record("letter"),
    playRejected: record("rejected"),
    playMenuOpened: record("menuOpened"),
    playItemChosen: record("itemChosen"),
    setVolume: (volume) => void calls.push(`volume:${volume}`),
    playSample: (mode) => void calls.push(`sample:${mode}`),
    startAlarm() {
      calls.push("startAlarm");
      if (alarmOn) return;
      alarmOn = true;
      setAlarmStatus("playing");
    },
    stopAlarm() {
      calls.push("stopAlarm");
      if (!alarmOn) return;
      alarmOn = false;
      setAlarmStatus(null);
    },
    alarmStatus: () => status,
    subscribeAlarmStatus(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    setAlarmStatus,
  };
}
