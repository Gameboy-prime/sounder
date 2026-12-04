/** The AlarmOverlay's fixed strings, kept out of the component files so they export only components. */

import { pressWords } from "../shared/keyboard-detection";
import type { PressControl } from "../shared/keyboard-detection";

export const ALARM_HEADING = "Help needed";
export const ALARM_STOP_LABEL = "Stop alarm";

/**
 * The control on the alarm, which has no brass key: a touch device holds the screen, since the
 * whole overlay is the switch target there.
 */
function alarmTarget(control: PressControl): string {
  return control.kind === "touch" ? "the screen" : pressWords(control).target;
}

export function alarmInstruction(control: PressControl): string {
  return `To stop the alarm, long hold ${alarmTarget(control)} or press Stop alarm.`;
}

export function alarmSoundBlockedText(control: PressControl): string {
  const press = control.kind === "touch" ? "Touch the screen" : pressWords(control).press;
  return `The alarm sound is not playing yet. ${press} once to start it.`;
}

/** Read once per raise through `role="alert"`. */
export const ALARM_ALERT_TEXT = "Help needed. The alarm is sounding.";
export const ALARM_SOUND_UNAVAILABLE_TEXT =
  "This device cannot play the alarm sound. Show this screen to someone nearby.";
export const ALARM_SPEECH_UNAVAILABLE_TEXT =
  "This device cannot speak aloud. Show this screen to someone nearby.";
export const STOP_METER_TEXT = "Keep holding to stop";
/** Shown while a press that began before the Alarm is still down (it cannot stop the Alarm). */
export const ALARM_LET_GO_TEXT = "Let go of the switch, then long hold to stop.";
