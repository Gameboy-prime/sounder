/**
 * Input layer public surface
 *
 * Converts browser events (keyboard, pointer, gamepad) into SwitchEvents.
 * Has no knowledge of Morse or timing thresholds.
 *
 * Modules to implement:
 *   switch-event  — SwitchEvent type and helpers
 *   keyboard      — keydown / keyup → SwitchEvent
 *   pointer       — pointerdown / pointerup / pointercancel → SwitchEvent
 *   gamepad       — Gamepad API polling → SwitchEvent
 */

export type { SwitchEvent, SwitchSource } from "./types";
