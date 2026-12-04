/**
 * The views of the Settings screen and what each shows: its scan items, its title, its group
 * and its announcement. The reducer that moves between views is in
 * settings-nav.ts.
 *
 *   groups        Input, Timing, Voice, Sound, Display, Data, Back            (title "Settings")
 *   group         the group's rows, Back                                       (title: the group)
 *   options       a choice row's options, Back                                 (title: the row)
 *   number        the number editor: no list; tap steps, hold confirms, long hold cancels
 *   confirm       Cancel, then the destructive action                          (Data group)
 *   key-capture   Cancel, while the next raw key is read
 *   switch-check  Keep change (sources only), Cancel
 *   timing-check  Keep new timing, Undo
 *
 * Pure: no React, no DOM, no clock, no store.
 */

import { updateListLength } from "../../engine";
import type { TimingSettings } from "../../state";
import { joinSentences } from "../shared/announce";
import { NUMBER_ROWS } from "./number-rows";
import type { NumberRowId } from "./number-rows";
import {
  BACK_ITEM,
  GROUPS,
  choiceOptions,
  groupLabel,
  groupRows,
  rowItem,
  rowLabel,
} from "./settings-model";
import type {
  ChoiceRowId,
  DataAction,
  GroupId,
  KeyRowId,
  SettingRow,
  SettingsContext,
  SettingsItem,
} from "./settings-model";
import { KEY_CAPTURE_INSTRUCTION, RESET_EVERYTHING_TITLE, SETTINGS_TITLE } from "./settings-text";
import { checkInstruction } from "./switch-check";
import type { InputProposal } from "./switch-check";
import type { StepValue } from "./value-stepper";
import { UI_WORDS } from "../shared/ui-words";

/** Where a view returns to: a row of a group, highlighted. */
export interface ReturnTo {
  readonly group: GroupId;
  readonly row: SettingRow;
}

export type SettingsView =
  | { readonly kind: "groups"; readonly index: number }
  | { readonly kind: "group"; readonly group: GroupId; readonly index: number }
  | {
      readonly kind: "options";
      readonly at: ReturnTo;
      readonly row: ChoiceRowId;
      readonly index: number;
    }
  | {
      readonly kind: "number";
      readonly at: ReturnTo;
      readonly row: NumberRowId;
      readonly pending: StepValue;
    }
  | {
      readonly kind: "confirm";
      readonly at: ReturnTo;
      readonly action: DataAction;
      readonly index: number;
    }
  | {
      readonly kind: "key-capture";
      readonly at: ReturnTo;
      readonly row: KeyRowId;
      readonly refusal: string | null;
      readonly index: number;
    }
  | {
      readonly kind: "switch-check";
      readonly at: ReturnTo;
      readonly proposal: InputProposal;
      readonly index: number;
    }
  | {
      readonly kind: "timing-check";
      readonly at: ReturnTo;
      readonly previous: TimingSettings;
      readonly index: number;
    };

export const INITIAL_SETTINGS_VIEW: SettingsView = { kind: "groups", index: 0 };

const CONFIRM_TITLE: Readonly<Record<DataAction, string>> = {
  "clear-log": "Clear the conversation log?",
  "clear-learned": "Clear learned words? Your shorthand stays.",
  "reset-all": RESET_EVERYTHING_TITLE,
};

const TIMING_CHECK_TITLE = "Your presses are now read with the new timing. Keep it?";

function item(id: string, label: string, kind: SettingsItem["kind"]): SettingsItem {
  return { id, label, kind };
}

/** The scan items of a view, in scan order. The number editor has none. */
export function navItems(view: SettingsView, context: SettingsContext): readonly SettingsItem[] {
  switch (view.kind) {
    case "groups":
      return [...GROUPS.map((g) => item(`group-${g.id}`, g.label, "setting")), BACK_ITEM];
    case "group":
      return [...groupRows(view.group, context).map((row) => rowItem(row, context)), BACK_ITEM];
    case "options":
      return [...choiceOptions(view.row, context), BACK_ITEM];
    case "number":
      return [];
    case "confirm":
      return [
        item("cancel", UI_WORDS.cancel, "cancel"),
        item("confirm", rowLabel({ kind: "action", id: view.action }), "confirm"),
      ];
    case "key-capture":
      return [item("cancel", UI_WORDS.cancel, "cancel")];
    case "switch-check":
      return view.proposal.kind === "sources"
        ? [item("keep", "Keep change", "confirm"), item("cancel", UI_WORDS.cancel, "cancel")]
        : [item("cancel", UI_WORDS.cancel, "cancel")];
    case "timing-check":
      return [item("keep", "Keep new timing", "confirm"), item("undo", "Undo", "cancel")];
  }
}

/** The visible title of a view. */
export function navTitle(view: SettingsView, context: SettingsContext): string {
  switch (view.kind) {
    case "groups":
      return SETTINGS_TITLE;
    case "group":
      return groupLabel(view.group);
    case "options":
      return rowLabel({ kind: "choice", id: view.row });
    case "number":
      return NUMBER_ROWS[view.row].label;
    case "confirm":
      return CONFIRM_TITLE[view.action];
    case "key-capture":
      return view.refusal ?? KEY_CAPTURE_INSTRUCTION;
    case "switch-check":
      return checkInstruction(view.proposal, context.settings);
    case "timing-check":
      return TIMING_CHECK_TITLE;
  }
}

/** The group a view belongs to, for the subtitle. Null on the group list. */
export function navGroup(view: SettingsView): GroupId | null {
  if (view.kind === "groups") return null;
  return view.kind === "group" ? view.group : view.at.group;
}

export function itemAnnouncement(entry: SettingsItem | undefined): string {
  if (!entry) return "";
  const value = entry.value === undefined ? "" : `: ${entry.value}`;
  const unavailable = entry.unavailable === undefined ? "" : `. Unavailable. ${entry.unavailable}`;
  return `${entry.label}${value}${unavailable}`;
}

/** Keeps the highlight inside the view's list, whatever changed underneath. */
export function normaliseView(view: SettingsView, context: SettingsContext): SettingsView {
  if (view.kind === "number") return view;
  const length = navItems(view, context).length;
  const raw = Number.isInteger(view.index) && view.index >= 0 ? view.index : 0;
  const index = updateListLength({ listLength: length, index: raw }, length).index;
  return index === view.index ? view : { ...view, index };
}

/** What is announced as a view opens: its title and highlighted item, or the pending number. */
export function viewAnnouncement(view: SettingsView, context: SettingsContext): string {
  const valid = normaliseView(view, context);
  if (valid.kind === "number") {
    const row = NUMBER_ROWS[valid.row];
    return `${row.label}: ${row.format(valid.pending, context.settings)}. ${row.range(context.settings)}`;
  }
  return joinSentences(
    navTitle(valid, context),
    itemAnnouncement(navItems(valid, context)[valid.index]),
  );
}
