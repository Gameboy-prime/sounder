import { switchTargetProps } from "../../input";
import type { SwitchSource } from "../../input";

const SOURCE_LABEL: Readonly<Record<SwitchSource, string>> = {
  keyboard: "Keyboard",
  pointer: "Touch or mouse",
  gamepad: "Gamepad",
  blink: "Blink",
};

interface BrassKeyProps {
  readonly pressed: boolean;
  readonly activeSource: SwitchSource | null;
}

/**
 * The brass key. It is the pointer switch target, depresses on down and returns on up,
 * and says which switch source is active.
 *
 * Switch path: scan position none (it is the switch itself). Tap, hold and long hold
 * on it are the three gestures.
 */
export function BrassKey({ pressed, activeSource }: BrassKeyProps) {
  return (
    <div
      {...switchTargetProps()}
      role="button"
      tabIndex={0}
      aria-pressed={pressed}
      className={`brass-key${pressed ? " brass-key--down" : ""}`}
      data-pressed={pressed ? "true" : "false"}
    >
      <span className="brass-key__name">
        Key
      </span>
      <span className="brass-key__hint">
        Tap dot. Hold dash. Long hold menu.
      </span>
      <span className="brass-key__source" data-testid="active-source">
        {activeSource ? SOURCE_LABEL[activeSource] : "Any switch"}
      </span>
    </div>
  );
}
