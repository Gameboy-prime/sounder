import { STOP_METER_TEXT } from "./alarm-text";
import { stopMeterReading } from "./stop-meter";

interface StopMeterProps {
  /** How long the press begun during the Alarm has been held, or null while no such press is down. */
  readonly elapsedMs: number | null;
  /** The effective long hold of that press, or null. */
  readonly longHoldMs: number | null;
  readonly reducedMotion: boolean;
}

/**
 * The stop meter: while a press begun during the Alarm is down, a bar fills toward the
 * operator's effective long hold with the text "Keep holding to stop". When it is full the
 * Alarm stops, while the switch is still down.
 *
 * Switch path: none. It is information only and has no scan position; the press it shows is the
 * switch itself. The geometry comes from `stopMeterReading`; with reduced motion the bar fills
 * in discrete steps at most three times a second, and has no transition.
 */
export function StopMeter({ elapsedMs, longHoldMs, reducedMotion }: StopMeterProps) {
  const pressed = elapsedMs !== null && longHoldMs !== null;
  const reading = pressed ? stopMeterReading(elapsedMs, longHoldMs, reducedMotion) : null;
  return (
    <div
      className="alarm-stop-meter"
      data-testid="stop-meter"
      data-pressed={pressed ? "true" : "false"}
    >
      {reading ? (
        <>
          <p className="alarm-stop-meter__label">{STOP_METER_TEXT}</p>
          <div
            className="alarm-stop-meter__track"
            role="progressbar"
            aria-label={STOP_METER_TEXT}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(reading.fraction * 100)}
            data-step={reading.step === null ? undefined : String(reading.step)}
          >
            <div
              className="alarm-stop-meter__fill"
              style={{ transform: `scaleX(${reading.fraction})` }}
            />
          </div>
        </>
      ) : null}
    </div>
  );
}
