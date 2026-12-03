import { switchTargetProps } from "../../input";
import type { SwitchSource } from "../../input";
import { sourceLabel } from "./source-label";

/** The gestures as they work on Compose. Other screens pass their own `hint`. */
export const COMPOSE_KEY_HINT = "Tap dot · Hold dash · Long hold menu";

interface BrassKeyProps {
  readonly pressed: boolean;
  readonly activeSource: SwitchSource | null;
  /** What each gesture does on this screen. Default: the Compose gestures. */
  readonly hint?: string;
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
export function BrassKey({ pressed, activeSource, hint = COMPOSE_KEY_HINT }: BrassKeyProps) {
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
