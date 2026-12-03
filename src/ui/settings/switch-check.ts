/**
 * Switch_Check and Key_Capture: changes that could lose the switch take effect only after the
 * operator proves the new configuration works, while the current one still cancels
 * (Requirements 14 and 15, Decisions 2 and 3). No timer: each step waits for the operator.
 *
 * A source change is proved by a hold from a switch that stays on, which reaches the screen
 * through the hub as usual. A keying mode or key change is proved by presses of the proposed
 * keys, which the hub does not deliver yet, so the controller reads them as raw keys and passes
 * each finished raw press here.
 *
 * Pure: no React, no DOM, no clock.
 */

import type { PressResult } from "../../engine";
import { RESERVED_KEYS } from "../../state";
import type { KeyingMode, SettableSource, Settings } from "../../state";
import type { KeyRowId } from "./settings-model";
import { keyName } from "./settings-text";

export type InputProposal =
  | { readonly kind: "sources"; readonly sources: readonly SettableSource[] }
  | { readonly kind: "keying"; readonly mode: KeyingMode }
  | { readonly kind: "key"; readonly row: KeyRowId; readonly code: string };

/** A finished press of a raw key, classified with the timing in force. */
export interface RawPress {
  readonly code: string;
  readonly result: PressResult;
}

const KEY_ROLE: Readonly<Record<KeyRowId, string>> = {
  primary: "switch key",
  dot: "dot key",
  dash: "dash key",
};

const RESERVED_REASON: Readonly<Record<string, string>> = {
  Enter: "Enter is kept for the Stop alarm button. Choose another key.",
  NumpadEnter: "Enter is kept for the Stop alarm button. Choose another key.",
  Tab: "Tab moves between controls for helpers. Choose another key.",
  Escape: "Escape is kept for closing things. Choose another key.",
};

/** The keys a raw press may prove, which the hub does not deliver while the check is shown. */
export function proofKeys(proposal: InputProposal, settings: Settings): readonly string[] {
  const keys = settings.keyboardKeys;
  if (proposal.kind === "key") return [proposal.code];
  if (proposal.kind === "keying") {
    return proposal.mode === "two-switch" ? [keys.dot, keys.dash] : [keys.primary];
  }
  return [];
}

/** The keys the hub delivers now, which a Key_Capture leaves to the hub. */
export function activeSwitchKeys(settings: Settings): readonly string[] {
  const keys = settings.keyboardKeys;
  return settings.keyingMode === "one-switch" ? [keys.primary] : [keys.dot, keys.dash];
}

/** Why a captured key cannot be the switch key for `row`, or null when it can. */
export function keyRefusal(code: string, row: KeyRowId, settings: Settings): string | null {
  if (RESERVED_KEYS.includes(code)) return RESERVED_REASON[code] ?? "Choose another key.";
  const keys = settings.keyboardKeys;
  const other = (Object.keys(KEY_ROLE) as KeyRowId[]).find(
    (role) => role !== row && keys[role] === code,
  );
  return other === undefined
    ? null
    : `${keyName(code)} is the ${KEY_ROLE[other]}. Choose another key.`;
}

/** The one line that says which presses keep the change (Requirement 14.2). */
export function checkInstruction(proposal: InputProposal, settings: Settings): string {
  const keys = settings.keyboardKeys;
  switch (proposal.kind) {
    case "sources":
      return "Hold a switch that stays on to keep this change. Long hold to cancel.";
    case "keying":
      return proposal.mode === "two-switch"
        ? `Tap ${keyName(keys.dot)}, then hold ${keyName(keys.dash)}, to use two switches. Long hold your switch to cancel.`
        : `Hold ${keyName(keys.primary)} to use one switch. Long hold your switch to cancel.`;
    case "key":
      return `Hold ${keyName(proposal.code)} to use it as your ${KEY_ROLE[proposal.row]}. Long hold your switch to cancel.`;
  }
}

/** What the settings become when the check passes. */
export function proposedChange(proposal: InputProposal, settings: Settings): Partial<Settings> {
  switch (proposal.kind) {
    case "sources":
      return { enabledSources: proposal.sources };
    case "keying":
      return { keyingMode: proposal.mode };
    case "key":
      return { keyboardKeys: { ...settings.keyboardKeys, [proposal.row]: proposal.code } };
  }
}

/**
 * One raw press during a keying or key check. `progress` counts the proof presses made so far:
 * two-switch needs a tap on the dot key and then a hold on the dash key; the others need one hold.
 */
export function proofStep(
  proposal: InputProposal,
  settings: Settings,
  progress: number,
  press: RawPress,
): { readonly progress: number; readonly done: boolean } {
  const keys = settings.keyboardKeys;
  if (proposal.kind === "keying" && proposal.mode === "two-switch") {
    if (press.code === keys.dot && press.result === "dot") return { progress: 1, done: false };
    const done = progress === 1 && press.code === keys.dash && press.result === "dash";
    return { progress: done ? 2 : progress, done };
  }
  const [key] = proofKeys(proposal, settings);
  const done = press.code === key && press.result === "dash";
  return { progress: done ? 1 : progress, done };
}
