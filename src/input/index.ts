/**
 * Input layer public surface.
 *
 * Converts browser events (keyboard, pointer, gamepad) into SwitchEvents and
 * merges them into one well-formed stream. Has no knowledge of Morse, press
 * length or minimum press: the engine does that.
 *
 * Usage:
 *   const env = createBrowserEnvironment();
 *   const hub = createSwitchHub(env);
 *   hub.subscribe((event) => keyer(event));
 *   hub.start();
 *   // mark the on-screen key with <div {...switchTargetProps()} />
 */

export type {
  Clock,
  DocumentTarget,
  EventTarget_,
  GamepadButtonSnapshot,
  GamepadConfig,
  GamepadProvider,
  GamepadSnapshot,
  KeyboardConfig,
  ReleaseCause,
  Scheduler,
  Sink,
  SwitchEvent,
  SwitchId,
  SwitchSource,
  SwitchingMode,
} from "./types";
export { defaultGamepadConfig, defaultKeyboardConfig } from "./types";

export type { BrowserEnvironment } from "./browser-environment";
export { createBrowserEnvironment } from "./browser-environment";

export type { KeyboardSource } from "./keyboard-source";
export { createKeyboardSource } from "./keyboard-source";

export { isStrayKey } from "./stray-key";

export type { PointerSource } from "./pointer-source";
export { createPointerSource, switchTargetProps } from "./pointer-source";

export type { GamepadSource } from "./gamepad-source";
export { createGamepadSource } from "./gamepad-source";

export type { SwitchHub, SwitchHubEnvironment } from "./hub";
export { createSwitchHub } from "./hub";

export type { Haptics, VibrationApi } from "./haptics";
export { createHaptics } from "./haptics";
