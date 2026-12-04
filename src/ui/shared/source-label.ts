import type { SwitchSource } from "../../input";

/** Plain-words names for the switch sources, shared by the header and the key. */
const SOURCE_LABEL: Readonly<Record<SwitchSource, string>> = {
  keyboard: "Keyboard",
  pointer: "Touch or mouse",
  gamepad: "Gamepad",
  blink: "Blink",
};

/** Shown before the first press, when no source is known yet. */
const ANY_SWITCH_LABEL = "Any switch";

export function sourceLabel(source: SwitchSource | null): string {
  return source ? SOURCE_LABEL[source] : ANY_SWITCH_LABEL;
}
