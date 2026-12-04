/**
 * The Compose keyer: the keyer state for this screen, in the keying mode in force, stepped
 * through the session so every press teaches the operator's timing.
 *
 * Each Compose controller owns one, so a new controller never inherits half a letter.
 */

import { keyWithSession } from "../../compose";
import type { Session } from "../../compose";
import { initialKeyerState } from "../../engine";
import type { KeyerEvent, KeyerOutput, KeyerState } from "../../engine";
import type { SwitchSource } from "../../input";
import type { KeyingMode } from "../../state";

export interface ComposeKeyer {
  state(): KeyerState;
  /** True in two-switch mode, where the dot switch is always a tap and the dash switch a hold. */
  twoSwitch(): boolean;
  /** True while a letter waits to commit or a word space is armed. */
  pending(): boolean;
  /** Back to an empty keyer, dropping anything pending. */
  reset(): void;
  /** Switches the keying mode, starting the keyer empty. Returns false when it was already set. */
  setMode(mode: KeyingMode): boolean;
  step(event: KeyerEvent, source: SwitchSource): readonly KeyerOutput[];
}

function optionsFor(mode: KeyingMode) {
  return mode === "two-switch" ? { twoSwitch: true, dotSwitchId: "dot" } : undefined;
}

export function createComposeKeyer(
  session: Pick<Session, "timing" | "setAdaptive">,
  initialMode: KeyingMode,
): ComposeKeyer {
  let mode = initialMode;
  let options = optionsFor(mode);
  let state = initialKeyerState(options);
  return {
    state: () => state,
    twoSwitch: () => options !== undefined,
    pending: () => state.sequence.length > 0 || state.spaceArmed,
    reset() {
      state = initialKeyerState(options);
    },
    setMode(next) {
      if (next === mode) return false;
      mode = next;
      options = optionsFor(next);
      state = initialKeyerState(options);
      return true;
    },
    step(event, source) {
      const result = keyWithSession(session, state, event, source);
      state = result.keyer;
      return result.outputs;
    },
  };
}
