/**
 * Settings navigator: what each gesture does in each view of the Settings_Screen, as a pure
 * reducer (Requirements 11 to 20). The views themselves are in settings-views.ts.
 *
 * Every list ends with Back, or starts with Cancel; a long hold goes back one level everywhere
 * and leaves to Compose from the group list (one-switch.md). Nothing here runs on a timer.
 *
 * Pure: no React, no DOM, no clock, no store. The controller applies the effects.
 */

import { scanReduce } from "../../engine";
import type { Settings, TimingSettings } from "../../state";
import type { SoundMode } from "../../speech";
import { NUMBER_ROWS } from "./number-rows";
import {
  GROUPS,
  choiceOptions,
  currentOptionIndex,
  groupRows,
  rowItem,
  rowLabel,
  rowUnavailable,
  toggledChange,
} from "./settings-model";
import type {
  ActionRowId,
  DataAction,
  GroupId,
  SettingRow,
  SettingsContext,
} from "./settings-model";
import { keyRefusal, proposedChange } from "./switch-check";
import type { InputProposal } from "./switch-check";
import { sameStep, stepValue } from "./value-stepper";
import { itemAnnouncement, navItems, normaliseView, viewAnnouncement } from "./settings-views";
import type { ReturnTo, SettingsView } from "./settings-views";

export type SettingsEffect =
  | { readonly type: "store"; readonly change: Partial<Settings> }
  | { readonly type: "announce"; readonly text: string }
  | { readonly type: "rejected"; readonly reason: string }
  | { readonly type: "leave" }
  | { readonly type: "sample-sound"; readonly mode: SoundMode }
  | { readonly type: "test-voice" }
  | { readonly type: "reset-learned" }
  | { readonly type: "timing-undo"; readonly previous: TimingSettings }
  | { readonly type: "data"; readonly action: DataAction };

export interface NavResult {
  readonly view: SettingsView;
  readonly effects: readonly SettingsEffect[];
}

export type NavInput = "next" | "choose" | "back";

const DONE_TEXT: Readonly<Record<DataAction, string>> = {
  "clear-log": "Conversation log cleared.",
  "clear-learned": "Learned words cleared.",
  "reset-all": "Everything reset. Your switch and timing stay.",
};

type ViewOf<K extends SettingsView["kind"]> = Extract<SettingsView, { kind: K }>;

function enter(
  view: SettingsView,
  ctx: SettingsContext,
  effects: readonly SettingsEffect[] = [],
): NavResult {
  const v = normaliseView(view, ctx);
  return { view: v, effects: [...effects, { type: "announce", text: viewAnnouncement(v, ctx) }] };
}

/** The group, with `at.row` highlighted; `ctx` is the context after any change. */
function toRow(
  at: ReturnTo,
  ctx: SettingsContext,
  effects: readonly SettingsEffect[] = [],
): NavResult {
  const rows = groupRows(at.group, ctx);
  const index = Math.max(
    0,
    rows.findIndex((r) => r.kind === at.row.kind && r.id === at.row.id),
  );
  return enter({ kind: "group", group: at.group, index }, ctx, effects);
}

/** The context as it will be once `change` is stored, so the next view reads the new values. */
function after(ctx: SettingsContext, change: Partial<Settings>): SettingsContext {
  return { ...ctx, settings: { ...ctx.settings, ...change } };
}

function back(view: SettingsView, ctx: SettingsContext): NavResult {
  switch (view.kind) {
    case "groups":
      return { view, effects: [{ type: "leave" }] };
    case "group":
      return enter({ kind: "groups", index: GROUPS.findIndex((g) => g.id === view.group) }, ctx);
    case "timing-check":
      return toRow(view.at, after(ctx, { timing: view.previous }), [
        { type: "timing-undo", previous: view.previous },
        { type: "announce", text: "Timing put back." },
      ]);
    case "switch-check":
    case "key-capture":
      return toRow(view.at, ctx, [{ type: "announce", text: "Not changed." }]);
    case "options":
    case "number":
    case "confirm":
      return toRow(view.at, ctx);
  }
}

function toggle(
  group: GroupId,
  row: Extract<SettingRow, { kind: "toggle" }>,
  ctx: SettingsContext,
  current: SettingsView,
): NavResult {
  const change = toggledChange(row.id, ctx.settings);
  if (change.enabledSources) {
    const proposal: InputProposal = { kind: "sources", sources: change.enabledSources };
    return enter({ kind: "switch-check", at: { group, row }, proposal, index: 0 }, ctx);
  }
  const text = itemAnnouncement(rowItem(row, after(ctx, change)));
  return {
    view: current,
    effects: [
      { type: "store", change },
      { type: "announce", text },
    ],
  };
}

function chooseAction(
  at: ReturnTo,
  action: ActionRowId,
  ctx: SettingsContext,
  current: SettingsView,
): NavResult {
  switch (action) {
    case "test-voice":
      return {
        view: current,
        effects: [{ type: "test-voice" }, { type: "announce", text: "Testing voice." }],
      };
    case "reset-learned":
      return enter({ kind: "timing-check", at, previous: ctx.settings.timing, index: 0 }, ctx, [
        { type: "reset-learned" },
      ]);
    case "clear-log":
    case "clear-learned":
    case "reset-all":
      return enter({ kind: "confirm", at, action, index: 0 }, ctx);
  }
}

function chooseRow(group: GroupId, row: SettingRow, ctx: SettingsContext): NavResult {
  const at: ReturnTo = { group, row };
  const current: SettingsView = { kind: "group", group, index: groupRows(group, ctx).indexOf(row) };
  const unavailable = rowUnavailable(row, ctx);
  if (unavailable !== undefined)
    return { view: current, effects: [{ type: "rejected", reason: unavailable }] };
  switch (row.kind) {
    case "choice":
      return enter(
        { kind: "options", at, row: row.id, index: currentOptionIndex(row.id, ctx) },
        ctx,
      );
    case "number":
      return enter(
        { kind: "number", at, row: row.id, pending: NUMBER_ROWS[row.id].read(ctx.settings) },
        ctx,
      );
    case "key":
      return enter({ kind: "key-capture", at, row: row.id, refusal: null, index: 0 }, ctx);
    case "toggle":
      return toggle(group, row, ctx, current);
    case "action":
      return chooseAction(at, row.id, ctx, current);
  }
}

function chooseOption(view: ViewOf<"options">, ctx: SettingsContext): NavResult {
  const option = choiceOptions(view.row, ctx)[view.index];
  if (!option) return back(view, ctx);
  const change = option.apply;
  if (change.keyingMode !== undefined && change.keyingMode !== ctx.settings.keyingMode) {
    const proposal: InputProposal = { kind: "keying", mode: change.keyingMode };
    return enter({ kind: "switch-check", at: view.at, proposal, index: 0 }, ctx);
  }
  const text = `${rowLabel({ kind: "choice", id: view.row })}: ${option.label}.`;
  return toRow(view.at, after(ctx, change), [
    { type: "store", change },
    { type: "announce", text },
  ]);
}

function confirmNumber(view: ViewOf<"number">, ctx: SettingsContext): NavResult {
  const row = NUMBER_ROWS[view.row];
  const unchanged = sameStep(row.read(ctx.settings), view.pending);
  const { change, minimumPressLowered } = row.confirm(ctx.settings, view.pending);
  const next = after(ctx, change);
  const effects: SettingsEffect[] = [
    { type: "store", change },
    {
      type: "announce",
      text: `${row.label}: ${row.format(row.read(next.settings), next.settings)}.`,
    },
  ];
  if (minimumPressLowered) {
    const press = NUMBER_ROWS["minimum-press"];
    const value = press.format(press.read(next.settings), next.settings);
    effects.push({ type: "announce", text: `Minimum press lowered to ${value}.` });
  }
  if (row.needsTimingCheck && !unchanged) {
    return enter(
      { kind: "timing-check", at: view.at, previous: ctx.settings.timing, index: 0 },
      next,
      effects,
    );
  }
  return toRow(view.at, next, effects);
}

/** Keep change on a source check: only a press from a switch that stays on proves it. */
function keepSourceChange(view: ViewOf<"switch-check">, ctx: SettingsContext): NavResult {
  const { proposal } = view;
  if (proposal.kind !== "sources") return back(view, ctx);
  const using = ctx.usingSource;
  if (using === null || using === "blink" || !proposal.sources.includes(using)) {
    return { view, effects: [{ type: "rejected", reason: "Use a switch that stays on." }] };
  }
  return completeCheck(view, ctx);
}

function choose(view: SettingsView, ctx: SettingsContext): NavResult {
  if (view.kind === "number") return confirmNumber(view, ctx);
  const entry = navItems(view, ctx)[view.index];
  if (entry?.kind === "back" || (entry?.kind === "cancel" && view.kind !== "timing-check")) {
    return back(view, ctx);
  }
  switch (view.kind) {
    case "groups": {
      const group = GROUPS[view.index];
      return group ? enter({ kind: "group", group: group.id, index: 0 }, ctx) : back(view, ctx);
    }
    case "group": {
      const row = groupRows(view.group, ctx)[view.index];
      return row ? chooseRow(view.group, row, ctx) : back(view, ctx);
    }
    case "options":
      return chooseOption(view, ctx);
    case "confirm":
      return toRow(view.at, ctx, [
        { type: "data", action: view.action },
        { type: "announce", text: DONE_TEXT[view.action] },
      ]);
    case "switch-check":
      return keepSourceChange(view, ctx);
    case "timing-check":
      return view.index === 0
        ? toRow(view.at, ctx, [{ type: "announce", text: "New timing kept." }])
        : back(view, ctx);
    case "key-capture":
      return back(view, ctx);
  }
}

function next(view: SettingsView, ctx: SettingsContext): NavResult {
  if (view.kind === "number") {
    const row = NUMBER_ROWS[view.row];
    const pending = stepValue(row.steps(ctx.settings), view.pending);
    return {
      view: { ...view, pending },
      effects: [{ type: "announce", text: row.format(pending, ctx.settings) }],
    };
  }
  const entries = navItems(view, ctx);
  const index = scanReduce({ listLength: entries.length, index: view.index }, { type: "next" })
    .state.index;
  const effects: SettingsEffect[] = [{ type: "announce", text: itemAnnouncement(entries[index]) }];
  const sound =
    view.kind === "options" && view.row === "sound"
      ? choiceOptions("sound", ctx)[index]
      : undefined;
  if (sound?.apply.soundMode) effects.push({ type: "sample-sound", mode: sound.apply.soundMode });
  return { view: { ...view, index }, effects };
}

/** Applies one scan gesture to a view. Total: any view, any input, any context. */
export function navReduce(view: SettingsView, input: NavInput, ctx: SettingsContext): NavResult {
  const v = normaliseView(view, ctx);
  if (input === "next") return next(v, ctx);
  if (input === "back") return back(v, ctx);
  return choose(v, ctx);
}

/** The proof presses were made: store the proposed change and return to the Input group. */
export function completeCheck(view: SettingsView, ctx: SettingsContext): NavResult {
  if (view.kind !== "switch-check") return { view, effects: [] };
  const change = proposedChange(view.proposal, ctx.settings);
  return toRow(view.at, after(ctx, change), [
    { type: "store", change },
    { type: "announce", text: "Change kept." },
  ]);
}

/** A raw key was pressed and released during Key_Capture. */
export function captureKey(view: SettingsView, code: string, ctx: SettingsContext): NavResult {
  if (view.kind !== "key-capture") return { view, effects: [] };
  const refusal = keyRefusal(code, view.row, ctx.settings);
  if (refusal !== null)
    return { view: { ...view, refusal }, effects: [{ type: "rejected", reason: refusal }] };
  const proposal: InputProposal = { kind: "key", row: view.row, code };
  return enter({ kind: "switch-check", at: view.at, proposal, index: 0 }, ctx);
}
