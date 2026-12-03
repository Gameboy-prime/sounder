/**
 * The hub a screen controller sees.
 *
 * `ComposeHub` is the part of the Switch_Hub a screen uses. `ScreenHub` adds `onInterrupt`:
 * the Alarm_Controller owns the real hub, forwards switch events to the visible screen only
 * while the Alarm is idle, and calls each interrupt listener once when the Alarm takes the
 * switch away mid-press. On a ScreenHub, `start` and `stop` do nothing, so a screen's calls to
 * them never change the real hub's lifecycle.
 */

import type { SwitchHub } from "../../input";

export type ComposeHub = Pick<
  SwitchHub,
  "subscribe" | "start" | "stop" | "setSwitchingMode" | "getFirstSource"
>;

export interface ScreenHub extends ComposeHub {
  /** Called when the Alarm takes the switch away mid-press. Returns an unsubscribe function. */
  onInterrupt(listener: () => void): () => void;
}
