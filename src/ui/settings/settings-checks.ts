/**
 * Key capture and the switch check: the two Settings steps that read keys the hub does not
 * deliver, and the only place that changes which sources the real hub has on.
 *
 * - Raw keys are read only during key capture and the key checks, so no other key is heard.
 * - A source being turned on is delivered by the hub only while its check is shown, so the
 *   operator can prove it works; leaving the check, or the screen, puts the stored sources back
 *   through one path.
 * - A check passes on presses of the proposed keys, read with the keyboard timing in force.
 */

import type { Session } from "../../compose";
import { classifyPress } from "../../engine";
import type { Clock, EventTarget_, SwitchHub } from "../../input";
import type { SettingsStore } from "../../state";
import type { FinishedRawPress, RawKeySource } from "../shared/switch-presses";
import type { StrayKeyNotice } from "../shared/stray-key-notice";
import { createRawKeyReader } from "./raw-keys";
import type { SettingsContext } from "./settings-model";
import { captureKey, completeCheck } from "./settings-nav";
import type { SettingsNavResult } from "./settings-nav";
import type { SettingsView } from "./settings-views";
import { activeSwitchKeys, proofKeys, proofStep } from "./switch-check";

export interface SettingsChecksDeps {
  readonly keys: EventTarget_;
  readonly clock: Clock;
  readonly switches: Pick<SwitchHub, "setEnabledSources">;
  readonly settings: Pick<SettingsStore, "getSettings">;
  readonly session: Pick<Session, "effective">;
  /** Held back while raw keys are read, so a key being chosen is not called a stray key. */
  readonly strayKeys?: Pick<StrayKeyNotice, "suspend">;
}

/** What a raw press asks of the controller: a new view, and whether a check just passed. */
interface RawPressOutcome {
  readonly result: SettingsNavResult;
  readonly checkPassed: boolean;
}

export interface SettingsChecks {
  /** The raw keys, as a second press channel for the shared press handling. */
  readonly rawKeys: RawKeySource;
  /** Call on every view change, with the view before and after. */
  follow(before: SettingsView, after: SettingsView): void;
  /** The screen is leaving while `view` is shown: stop reading and put the sources back. */
  leave(view: SettingsView): void;
  /** Whether a raw key counts as a press in `view`. */
  accepts(view: SettingsView, code: string): boolean;
  /** Reads a finished raw press in `view`, or null when it changes nothing. */
  read(
    view: SettingsView,
    press: FinishedRawPress,
    context: SettingsContext,
  ): RawPressOutcome | null;
}

function readsRawKeys(view: SettingsView): boolean {
  return (
    view.kind === "key-capture" ||
    (view.kind === "switch-check" && view.proposal.kind !== "sources")
  );
}

export function createSettingsChecks(deps: SettingsChecksDeps): SettingsChecks {
  const rawKeys = createRawKeyReader(deps.keys, deps.clock);
  /** Proof presses made so far in the current switch check. */
  let proofProgress = 0;
  let liftStrayKeyHold: (() => void) | null = null;

  function startReading(): void {
    rawKeys.start();
    liftStrayKeyHold ??= deps.strayKeys?.suspend() ?? null;
  }

  function stopReading(): void {
    rawKeys.stop();
    liftStrayKeyHold?.();
    liftStrayKeyHold = null;
  }

  function restoreSources(): void {
    deps.switches.setEnabledSources(new Set(deps.settings.getSettings().enabledSources));
  }

  return {
    rawKeys,
    follow(before, after) {
      if (readsRawKeys(after)) startReading();
      else stopReading();
      if (after.kind === "switch-check" && before.kind !== "switch-check") {
        proofProgress = 0;
        if (after.proposal.kind === "sources") {
          const current = deps.settings.getSettings().enabledSources;
          deps.switches.setEnabledSources(new Set([...current, ...after.proposal.sources]));
        }
      }
      if (before.kind === "switch-check" && after.kind !== "switch-check") restoreSources();
    },
    leave(view) {
      stopReading();
      if (view.kind === "switch-check") restoreSources();
    },
    accepts(view, code) {
      const current = deps.settings.getSettings();
      if (view.kind === "key-capture") return !activeSwitchKeys(current).includes(code);
      return view.kind === "switch-check" && proofKeys(view.proposal, current).includes(code);
    },
    read(view, press, context) {
      if (view.kind === "key-capture") {
        return { result: captureKey(view, press.code, context), checkPassed: false };
      }
      if (view.kind !== "switch-check") return null;
      const result = classifyPress(press.durationMs, deps.session.effective("keyboard"));
      const step = proofStep(view.proposal, context.settings, proofProgress, {
        code: press.code,
        result,
      });
      proofProgress = step.progress;
      return step.done ? { result: completeCheck(view, context), checkPassed: true } : null;
    },
  };
}
