/**
 * What to press, in the words of the device in use. This is the one place that names the
 * control: the Welcome prompt, the brass key's first line, the empty-state and hint lines, the
 * tour and the stray-key notice all build on it, so no screen keeps a copy.
 *
 * A browser cannot ask whether a keyboard is attached, and nothing here asks for a permission
 * or leaves the device. The device is assumed to have a keyboard unless it is touch only: it
 * has touch points, its main pointer is coarse and it cannot hover. A laptop with a touch
 * screen keeps a mouse or trackpad as its main pointer, so it still counts as having a
 * keyboard; a phone or a tablet without one does not. A wrong guess costs one line of text,
 * since the brass key works either way.
 *
 * A press from a game controller, a blink or an accessibility switch is named "your switch":
 * Sounder cannot know which button it is.
 */

import type { SwitchSource } from "../../input";
import type { KeyingMode, Settings } from "../../state";
import { keyInSentence, keyLabel } from "./key-name";
import { CONTROL_WORDS } from "./ui-words";

type KeyboardKeys = Settings["keyboardKeys"];

/** What the detection reads from the device. */
export interface DeviceInput {
  readonly maxTouchPoints: number;
  /** Whether a CSS media query matches, as `matchMedia(query).matches` does. */
  matches(query: string): boolean;
}

/** The device this page runs on. */
function browserDeviceInput(): DeviceInput {
  return {
    maxTouchPoints: typeof navigator === "undefined" ? 0 : navigator.maxTouchPoints,
    matches: (query) => typeof matchMedia === "function" && matchMedia(query).matches,
  };
}

export function hasPhysicalKeyboard(device: DeviceInput = browserDeviceInput()): boolean {
  const touchOnly =
    device.maxTouchPoints > 0 &&
    device.matches("(pointer: coarse)") &&
    !device.matches("(hover: hover)");
  return !touchOnly;
}

/** The control the operator presses, as far as Sounder can tell. */
export type PressControl =
  /** `codes` are the keys Sounder listens to: one in one-switch mode, dot and dash in two-switch. */
  | { readonly kind: "keyboard"; readonly codes: readonly string[] }
  | { readonly kind: "touch" }
  | { readonly kind: "switch" };

/** Space, the default switch key. Used where no App supplies the settings, as in a component test. */
export const DEFAULT_PRESS_CONTROL: PressControl = { kind: "keyboard", codes: ["Space"] };

/** Names the control for the source in use now (null before the first press). */
export type PressControlSource = (activeSource: SwitchSource | null) => PressControl;

export interface PressContext {
  readonly hasKeyboard: boolean;
  readonly activeSource: SwitchSource | null;
  readonly keys: KeyboardKeys;
  readonly keyingMode: KeyingMode;
}

/** The keys Sounder listens to for the keyboard, by keying mode. */
export function listenedKeys(keys: KeyboardKeys, keyingMode: KeyingMode): readonly string[] {
  return keyingMode === "two-switch" ? [keys.dot, keys.dash] : [keys.primary];
}

export function resolvePressControl(context: PressContext): PressControl {
  const { activeSource } = context;
  if (activeSource === "gamepad" || activeSource === "blink") return { kind: "switch" };
  if (activeSource === "keyboard" || context.hasKeyboard) {
    return { kind: "keyboard", codes: listenedKeys(context.keys, context.keyingMode) };
  }
  return { kind: "touch" };
}

/** The key or keys in a sentence: "the space bar", "the F key", "the F and J keys". */
function keysInSentence(codes: readonly string[]): string {
  const [first, second] = codes;
  if (first === undefined) return CONTROL_WORDS.key;
  if (second === undefined) return keyInSentence(first);
  return `the ${keyLabel(first)} and ${keyLabel(second)} keys`;
}

export interface PressWords {
  /** The control after a verb: "the space bar", "the key", "your switch". */
  readonly target: string;
  /** The whole instruction: "Press the space bar", "Touch the key", "Press your switch". */
  readonly press: string;
}

/**
 * The control in one-switch words. Two keys (two-switch mode) are "your switch", since "press
 * the F and J keys" would be wrong for a single dot or dash.
 */
export function pressWords(control: PressControl): PressWords {
  if (control.kind === "touch") {
    return { target: CONTROL_WORDS.key, press: `${CONTROL_WORDS.touch} ${CONTROL_WORDS.key}` };
  }
  if (control.kind === "keyboard" && control.codes.length === 1) {
    const target = keysInSentence(control.codes);
    return { target, press: `${CONTROL_WORDS.press} ${target}` };
  }
  return {
    target: CONTROL_WORDS.yourSwitch,
    press: `${CONTROL_WORDS.press} ${CONTROL_WORDS.yourSwitch}`,
  };
}

/** The Welcome prompt, and the brass key's label on Welcome: the same words in both places. */
export function welcomePrompt(control: PressControl): string {
  if (control.kind === "touch") return `${CONTROL_WORDS.touch} ${CONTROL_WORDS.brassKey}`;
  if (control.kind === "switch") return pressWords(control).press;
  const [first, second] = control.codes;
  // Two-switch mode wakes on either key.
  const keys =
    first !== undefined && second !== undefined
      ? `the ${keyLabel(first)} or ${keyLabel(second)} key`
      : keysInSentence(control.codes);
  return `${CONTROL_WORDS.press} ${keys}, or ${CONTROL_WORDS.click} ${CONTROL_WORDS.brassKey}`;
}

/** The brass key's first line, above the gestures; null where a switch needs no explaining. */
export function keyLine(control: PressControl): string | null {
  if (control.kind === "switch") return null;
  if (control.kind === "touch") return CONTROL_WORDS.touch;
  const [first, second] = control.codes;
  if (first === undefined) return null;
  if (second === undefined) return `${keyLabel(first)} or ${CONTROL_WORDS.click}`;
  return `${keyLabel(first)} or ${keyLabel(second)}`;
}

/** What the status line says when a key Sounder does not listen to is pressed. */
export function strayKeyNotice(codes: readonly string[]): string {
  const keys = keysInSentence(codes);
  return codes.length === 1
    ? `Sounder listens to ${keys} only. ${CONTROL_WORDS.press} it, or ${CONTROL_WORDS.click} ${CONTROL_WORDS.brassKey}.`
    : `Sounder listens to ${keys} only. ${CONTROL_WORDS.press} one of them.`;
}

/** The empty message line, which teaches the first letter. */
export function firstLetterPrompt(control: PressControl): string {
  return `${pressWords(control).press} once for E`;
}

/** The empty tape line. */
export function emptyTapeText(control: PressControl): string {
  return `${pressWords(control).press}. Your dots print here.`;
}
