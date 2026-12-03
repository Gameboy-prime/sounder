/**
 * Types for the switch input layer.
 *
 * A switch can only report "down" and "up" (one-switch.md). Every source turns
 * its own events into the one `SwitchEvent` shape below. Nothing here knows
 * about Morse, press length or minimum press; the engine does that.
 */

/** Which switch produced an event. One-switch mode always uses `primary`. */
export type SwitchId = "primary" | "dot" | "dash";

/** The device family an event came from. `blink` is delivered by a later spec through `hub.push`. */
export type SwitchSource = "keyboard" | "pointer" | "gamepad" | "blink";

/** Why the hub ended a press on its own. */
export type ReleaseCause = "window-blur" | "tab-hide" | "pointer-cancel";

/**
 * One edge of a press. Both edges need immediate visual feedback
 * (one-switch.md rule 7), so sources emit them synchronously.
 */
export interface SwitchEvent {
  type: "down" | "up";
  switchId: SwitchId;
  source: SwitchSource;
  /** Milliseconds from the injected `Clock`. */
  timestamp: number;
}

/** Receives each emitted event. */
export type Sink = (event: SwitchEvent) => void;

/** Injected time source in milliseconds. The only source of timestamps. */
export interface Clock {
  now(): number;
}

/** Injected animation-frame scheduler. */
export interface Scheduler {
  /** Runs `callback` once on the next frame. Returns a function that cancels it. */
  requestFrame(callback: () => void): () => void;
}

/**
 * Injected stand-in for `window`, `document` or an element.
 *
 * The trailing underscore avoids shadowing the DOM lib's global `EventTarget`
 * while keeping the name readable. Listeners take `unknown` because each source
 * narrows the event shape it needs itself.
 */
export interface EventTarget_ {
  addEventListener(
    type: string,
    listener: (event: unknown) => void,
    options?: { capture?: boolean },
  ): void;
  removeEventListener(
    type: string,
    listener: (event: unknown) => void,
    options?: { capture?: boolean },
  ): void;
}

/** An `EventTarget_` that also reports page visibility. */
export interface DocumentTarget extends EventTarget_ {
  readonly visibilityState: "visible" | "hidden";
}

export interface GamepadButtonSnapshot {
  pressed: boolean;
}

export interface GamepadSnapshot {
  index: number;
  connected: boolean;
  buttons: readonly GamepadButtonSnapshot[];
}

/** Returns the gamepads present right now. May throw; sources treat a throw as "none". */
export type GamepadProvider = () => readonly GamepadSnapshot[];

/** Keyboard `event.code` values for each switch. All three must differ. */
export interface KeyboardConfig {
  primaryKey: string;
  dotKey: string;
  dashKey: string;
}

/**
 * Gamepad button indices per switch.
 * One-switch mode: `buttons`, or any button when empty or absent.
 * Two-switch mode: `dotButtons` and `dashButtons`; a button in neither is ignored,
 * and a button in both is a dot.
 */
export interface GamepadConfig {
  buttons?: readonly number[];
  dotButtons?: readonly number[];
  dashButtons?: readonly number[];
}

export type SwitchingMode = "one-switch" | "two-switch";

/** Space for one switch, F for dot and J for dash. */
export const defaultKeyboardConfig: KeyboardConfig = {
  primaryKey: "Space",
  dotKey: "KeyF",
  dashKey: "KeyJ",
};

/**
 * One-switch mode: no `buttons` list, so any button is the switch.
 * Two-switch mode: button 0 (A) is the dot switch and button 1 (B) the dash switch.
 * A config that leaves `dotButtons` or `dashButtons` out falls back to these lists.
 */
export const defaultGamepadConfig: GamepadConfig = {
  dotButtons: [0],
  dashButtons: [1],
};
