import { switchTargetProps } from "../../input";
import type { SwitchSource } from "../../input";
import { COMPOSE_ZONE_NAMES } from "./hold-meter";
import { keyHint } from "./key-hint";
import { sourceLabel } from "./source-label";

/** The gestures as they work on Compose. Other screens pass their own `hint`. */
const COMPOSE_KEY_HINT = keyHint(COMPOSE_ZONE_NAMES);

interface BrassKeyProps {
  readonly pressed: boolean;
  readonly activeSource: SwitchSource | null;
  /** What each gesture does on this screen. Default: the Compose gestures. */
  readonly hint?: string;
  /**
   * A picture of the key inside a scene: no switch target, no role, no text. The real key is
   * always on the screen as well, so a picture of it must never be a second switch.
   */
  readonly decorative?: boolean;
}

/**
 * The brass key: a raised brass plate with a round dark knob. It is the pointer switch
 * target. On down the plate and knob drop 3 px at once and the plate darkens; on up they
 * return. The line under the knob says what each gesture does, and a small pill in the top
 * right corner names the active switch source.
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
  decorative = false,
}: BrassKeyProps) {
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
      <span className="brass-key__hint">{hint}</span>
      <span className="brass-key__source" data-testid="active-source">
        {sourceLabel(activeSource)}
      </span>
    </div>
  );
}
