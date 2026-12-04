/**
 * Whether to tell the visitor about the keyboard, and the Welcome prompt that follows from it.
 *
 * A browser cannot ask whether a keyboard is attached, and nothing here asks for a permission
 * or leaves the device. The prompt assumes a keyboard unless the device is touch only: it has
 * touch points, its main pointer is coarse and it cannot hover. A laptop with a touch screen
 * keeps a mouse or trackpad as its main pointer, so it still counts as having a keyboard; a
 * phone or a tablet without one does not. A wrong guess costs one line of text, since the
 * brass key works either way and any keyboard press still wakes the app.
 */

import { keyName } from "./key-name";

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

/** The Welcome prompt: what to press to wake the app. `primaryCode` is the operator's switch key. */
export function welcomePrompt(hasKeyboard: boolean, primaryCode: string): string {
  if (!hasKeyboard) return "Press the brass key";
  const key = primaryCode === "Space" ? "the space bar" : `the ${keyName(primaryCode)} key`;
  return `Press ${key}, or press the brass key`;
}
