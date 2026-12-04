/**
 * Every fixed line of text on the Settings screen, in one place so the wording stays consistent
 * (product.md: plain, short, respectful; sentence case; no exclamation marks).
 */

export const SETTINGS_TITLE = "Settings";

export const TIMING_NOTE =
  "Sounder learns your rhythm, but never makes the pauses shorter than these settings.";
export const TEXT_SAMPLE = "Sample: I would like some water.";
export const TEST_VOICE_SENTENCE = "This is how I sound.";
export const NO_VOICES = "This device has no speech voices.";
export const CANNOT_SAVE =
  "Settings cannot be saved on this device. They will be lost when the page closes.";

export const USING_THIS_SWITCH = "You are using this switch. Turn it off from another switch.";
export const KEYBOARD_OFF = "Turn Keyboard on first.";
export const KEY_CAPTURE_INSTRUCTION =
  "Press the key you want to use. Long hold your switch to cancel.";

export const RESET_EVERYTHING_TITLE =
  "Reset everything? Your switch and timing settings stay, so you can keep using Sounder.";

/** Zone names on the hold meter while scanning a list, and while stepping a number. */
export const LIST_ZONES = { dot: "Next", dash: "Choose", menu: "Back" } as const;
export const EDITOR_ZONES = { dot: "Step", dash: "Confirm", menu: "Cancel" } as const;
export const LIST_KEY_HINT = "Tap next · Hold choose · Long hold back";
export const EDITOR_KEY_HINT = "Tap step · Hold confirm · Long hold cancel";

/** A key's `event.code` as people say it: "KeyF" is "F", "Digit1" is "1", "ArrowUp" is "Arrow up". */
export function keyName(code: string): string {
  const letter = /^Key([A-Z])$/.exec(code);
  if (letter) return letter[1] ?? code;
  const digit = /^(?:Digit|Numpad)(\d)$/.exec(code);
  if (digit) return digit[1] ?? code;
  return code
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/ ([A-Z])/g, (_, c: string) => ` ${c.toLowerCase()}`);
}
