/**
 * Alarm UI.
 *
 *   alarm-controller  — the only subscriber to the real Switch_Hub; runs the Alarm_Machine,
 *                       routes switch events to screens while idle, starts and stops the alarm
 *   stop-meter        — pure Stop_Meter geometry (continuous, or stepped with reduced motion)
 *   AlarmOverlay      — the full-viewport "Help needed" alertdialog, with the Stop_Meter
 */

export { AlarmOverlay } from "./AlarmOverlay";
export { StopMeter } from "./StopMeter";
export { ALARM_SPEECH, ALARM_STOPPED_TEXT, createAlarmController } from "./alarm-controller";
export type { AlarmController, AlarmControllerDeps, AlarmSnapshot } from "./alarm-controller";
export { stopMeterReading, stopMeterSteps } from "./stop-meter";
export type { StopMeterReading } from "./stop-meter";
