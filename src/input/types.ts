/**
 * A normalised event from any switch source.
 *
 * Both down and up must produce immediate visual feedback (within one frame).
 * See one-switch.md rule 7: "Feedback for every press."
 */
export type SwitchEventKind = "down" | "up";

export type SwitchSource = "keyboard" | "pointer" | "gamepad" | "blink";

export interface SwitchEvent {
  kind: SwitchEventKind;
  /** High-resolution timestamp in ms (from performance.now() in callers). */
  timestamp: number;
  source: SwitchSource;
}
