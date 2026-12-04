import { switchTargetProps } from "../../input";
import type { SwitchSource } from "../../input";
import { COMPOSE_ZONE_NAMES } from "./hold-meter";
import { keyHint } from "./key-hint";
import { keyLine } from "./keyboard-detection";
import { sourceLabel } from "./source-label";
import { usePressControl } from "./usePressControl";

/** The gestures as they work on Compose. Other screens pass their own `hint`. */
const COMPOSE_KEY_HINT = keyHint(COMPOSE_ZONE_NAMES);

interface BrassKeyProps {
  readonly pressed: boolean;
  readonly activeSource: SwitchSource | null;
  /** What each gesture does on this screen. Default: the Compose gestures. */
  readonly hint?: string;
  /**
   * The line above the gestures that says how to press the key on this device. Default: from
   * the device and the source in use. Welcome passes null: its one label says it all.
   */
  readonly pressLine?: string | null;
  /**
   * A picture of the key inside a scene: no switch target, no role, no text. The real key is
   * always on the screen as well, so a picture of it must never be a second switch.
   */
  readonly decorative?: boolean;
}

/**
 * The brass key: a raised brass plate with a round dark knob. It is the pointer switch
 * target. On down the plate and knob drop 3 px at once and the plate darkens; on up they
 * return. Under the knob, one short line says how to press it on this device ("Space bar or
 * click", "Touch"; nothing for a game controller or a switch), and under that the line that
 * says what each gesture does. A small pill in the top right corner names the control in use.
 *
 * Shared by Compose and the switch screens that scan lists (for example Phrases).
 *
 * Switch path: scan position none (it is the switch itself). Tap, hold and long hold on
 * it are the three gestures. The visible text is the same as the accessible text.
 */
export function BrassKey({
  pressed,
  activeSource,
  hint = COMPOSE_KEY_HINT,
  pressLine,
  decorative = false,
}: BrassKeyProps) {
  const control = usePressControl(activeSource);
  if (decorative) {
    return (
      <div
        className={`brass-key brass-key--picture${pressed ? " brass-key--down" : ""}`}
        aria-hidden="true"
        data-pressed={pressed ? "true" : "false"}
      >
        <span className="brass-key__knob" />
      </div>
    );
  }
  const howToPress = pressLine === undefined ? keyLine(control) : pressLine;
  return (
    <div
      {...switchTargetProps()}
      role="button"
      tabIndex={0}
      aria-pressed={pressed}
      className={`brass-key${pressed ? " brass-key--down" : ""}`}
      data-pressed={pressed ? "true" : "false"}
    >
      <span className="sr-only">Key. </span>
      <span className="brass-key__knob" aria-hidden="true" data-testid="key-knob" />
      {howToPress ? (
        <span className="brass-key__press" data-testid="key-press-line">
          {howToPress}
        </span>
      ) : null}
      <span className="brass-key__hint">{hint}</span>
      <span className="brass-key__source" data-testid="active-source">
        {sourceLabel(activeSource, control)}
      </span>
    </div>
  );
}
