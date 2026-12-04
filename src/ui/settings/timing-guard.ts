/**
 * Keeps the operator's timing steady while they change it.
 *
 * - While the number editor is open, presses are read with the timing in force when it
 *   opened, so stepping the unit never changes what the next press means mid-edit.
 * - On entering the timing check, the learned timing is saved, so Undo puts back exactly what
 *   the operator had before the change.
 */

import type { AdaptiveSnapshot, Session } from "../../compose";
import type { EffectiveTiming } from "../../engine";
import type { SwitchSource } from "../../input";
import type { SettingsView } from "./settings-views";

export interface TimingGuard {
  /** Call on every view change, with the view before and after. */
  follow(before: SettingsView, after: SettingsView, source: SwitchSource): void;
  /** The timing to read a press from `source` with, in `view`. */
  timingFor(view: SettingsView, source: SwitchSource): EffectiveTiming;
  /** Undo in the timing check: the learned timing as it was before the change. */
  restoreAdaptive(): void;
}

export function createTimingGuard(
  session: Pick<Session, "effective" | "snapshotAdaptive" | "restoreAdaptive">,
): TimingGuard {
  let editorTiming: EffectiveTiming | null = null;
  let adaptiveBefore: AdaptiveSnapshot = session.snapshotAdaptive();
  return {
    follow(before, after, source) {
      if (after.kind === "timing-check" && before.kind !== "timing-check") {
        adaptiveBefore = session.snapshotAdaptive();
      }
      if (after.kind === "number" && before.kind !== "number") {
        editorTiming = session.effective(source);
      }
    },
    timingFor(view, source) {
      return view.kind === "number" && editorTiming ? editorTiming : session.effective(source);
    },
    restoreAdaptive() {
      session.restoreAdaptive(adaptiveBefore);
    },
  };
}
