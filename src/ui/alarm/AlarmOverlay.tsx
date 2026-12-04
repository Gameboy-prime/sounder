import { useEffect, useLayoutEffect, useRef } from "react";
import type { KeyboardEvent, MouseEvent } from "react";
import { switchTargetProps } from "../../input";
import { useReducedMotion } from "../shared/useReducedMotion";
import { usePressControl } from "../shared/usePressControl";
import type { AlarmController, AlarmSnapshot } from "./alarm-controller";
import {
  ALARM_ALERT_TEXT,
  ALARM_HEADING,
  ALARM_LET_GO_TEXT,
  ALARM_SPEECH_UNAVAILABLE_TEXT,
  ALARM_SOUND_UNAVAILABLE_TEXT,
  ALARM_STOP_LABEL,
  alarmInstruction,
  alarmSoundBlockedText,
} from "./alarm-text";
import { StopMeter } from "./StopMeter";
import "./alarm.css";

interface AlarmOverlayProps {
  readonly controller: Pick<AlarmController, "stopFromButton" | "overlayShown">;
  /** The controller's snapshot. The App renders the overlay only while `active`. */
  readonly snapshot: AlarmSnapshot;
  /** The in-app reduced motion setting. The system preference is always honoured as well. */
  readonly reducedMotion?: boolean;
}

/**
 * The alarm overlay: a full-viewport modal `alertdialog` that tells a carer the operator needs
 * help. It sits above every screen; the App makes the screen beneath `inert` while it shows.
 *
 * Switch path (one-switch.md):
 *   - Reach: keyed SOS (...---...) in Compose, or Alarm in the action menu. Any screen can raise it.
 *   - Move: nothing to move through. Taps and holds do nothing, so repeated presses in distress
 *     cannot stop it by accident. A press begun during the Alarm shows on the stop meter while it
 *     is held; a press that was already down when the Alarm rose shows "Let go of the switch,
 *     then long hold to stop." until it is released, so every down and up has visible feedback
 *     (the sidetone and clicks are silent while the alarm sounds).
 *   - Leave: long hold the switch. The Alarm stops as soon as the press reaches the operator's
 *     long hold, while the switch is still down, and its release is swallowed. The whole body is
 *     a pointer switch target, so a pointer operator can long hold anywhere on it.
 *   - The stop button is an extra for the carer: a real pointer click (`detail > 0`) or Enter.
 *     Switch keys never activate it: focus goes to the dialog, not the button, and a click that
 *     a key synthesises has `detail === 0`.
 *
 * Scan order: none. The overlay has no scan list; the stop button is the only focusable control
 * and is not part of any scan. Nothing here moves or disappears on a timer: the overlay stays
 * until a long hold or the stop button. The only motion is a border band whose opacity changes
 * once a second, and none at all with reduced motion. Timing and stopping live in the
 * alarm controller; this component only renders.
 */
export function AlarmOverlay({
  controller,
  snapshot,
  reducedMotion: reducedSetting = false,
}: AlarmOverlayProps) {
  const systemReduced = useReducedMotion();
  const control = usePressControl(null);
  const reducedMotion = reducedSetting || systemReduced;
  const dialogRef = useRef<HTMLDivElement>(null);

  // Focus into the dialog on mount (not the button, so Space can never press it), and back out on unmount.
  useLayoutEffect(() => {
    const previous = document.activeElement;
    dialogRef.current?.focus();
    return () => {
      if (
        previous instanceof HTMLElement &&
        previous !== document.body &&
        document.contains(previous)
      ) {
        previous.focus();
      } else if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
    };
  }, []);

  // "I need help" is spoken once per raise, after the overlay has rendered.
  const { raiseId } = snapshot;
  useEffect(() => {
    controller.overlayShown(raiseId);
  }, [controller, raiseId]);

  function onClick(event: MouseEvent<HTMLButtonElement>): void {
    // detail is 0 for a click that a key synthesises (Space or Enter on a focused button).
    if (event.detail > 0) controller.stopFromButton();
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>): void {
    if (event.key !== "Enter" || event.defaultPrevented) return;
    event.preventDefault();
    controller.stopFromButton();
  }

  const soundLine =
    snapshot.soundStatus === "unavailable"
      ? ALARM_SOUND_UNAVAILABLE_TEXT
      : snapshot.soundStatus === "blocked"
        ? alarmSoundBlockedText(control)
        : null;

  return (
    <div
      ref={dialogRef}
      className={`alarm-overlay${reducedMotion ? " alarm-overlay--reduced-motion" : ""}`}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="alarm-heading"
      aria-describedby="alarm-instruction"
      tabIndex={-1}
      data-testid="alarm-overlay"
    >
      <div
        className={`alarm-overlay__band${reducedMotion ? "" : " alarm-overlay__band--pulse"}`}
        data-testid="alarm-band"
        aria-hidden="true"
      />
      <div className="alarm-overlay__bar">
        <button
          type="button"
          className="alarm-overlay__stop"
          onClick={onClick}
          onKeyDown={onKeyDown}
        >
          {ALARM_STOP_LABEL}
        </button>
      </div>
      <div className="alarm-overlay__body" data-testid="alarm-body" {...switchTargetProps()}>
        <h2 id="alarm-heading" className="alarm-overlay__heading">
          {ALARM_HEADING}
        </h2>
        <p id="alarm-instruction" className="alarm-overlay__instruction">
          {alarmInstruction(control)}
        </p>
        <p key={raiseId} role="alert" className="alarm-overlay__sr">
          {ALARM_ALERT_TEXT}
        </p>
        {soundLine !== null ? (
          <p className="alarm-overlay__status" data-testid="alarm-sound-status">
            {soundLine}
          </p>
        ) : null}
        {snapshot.speechUnavailable ? (
          <p className="alarm-overlay__status" data-testid="alarm-speech-status">
            {ALARM_SPEECH_UNAVAILABLE_TEXT}
          </p>
        ) : null}
        {snapshot.pressIgnored ? (
          <p className="alarm-overlay__status" data-testid="alarm-let-go">
            {ALARM_LET_GO_TEXT}
          </p>
        ) : null}
        <StopMeter
          elapsedMs={snapshot.holdElapsedMs}
          longHoldMs={snapshot.longHoldMs}
          reducedMotion={reducedMotion}
        />
      </div>
    </div>
  );
}
