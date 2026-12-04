import type { SwitchSource } from "../../input";
import type { PressControl } from "./keyboard-detection";
import { keyLabel } from "./key-name";

/** Plain-words names for the switch sources, shared by the header and the key. */
const SOURCE_LABEL: Readonly<Record<SwitchSource, string>> = {
  keyboard: "Keyboard",
  pointer: "Touch or mouse",
  gamepad: "Gamepad",
  blink: "Blink",
};

/** Shown before the first press, when no source is known yet. */
const ANY_SWITCH_LABEL = "Any switch";

/**
 * The name of the control in use. The keyboard is named by its key ("Space bar") when the
 * control is known, so a visitor reads what to press, not the kind of device.
 */
export function sourceLabel(source: SwitchSource | null, control?: PressControl): string {
  if (source === "keyboard" && control?.kind === "keyboard" && control.codes.length > 0) {
    return control.codes.map(keyLabel).join(" and ");
  }
  return source ? SOURCE_LABEL[source] : ANY_SWITCH_LABEL;
}
