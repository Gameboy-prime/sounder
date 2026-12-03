/**
 * What the Settings_Screen renders, built from a view and the settings in force. Pure: the
 * controller calls `buildSettingsSnapshot` after every event, and the screen only renders it.
 */

import { effectiveTiming } from "../../engine";
import type { EffectiveTiming } from "../../engine";
import type { SwitchSource } from "../../input";
import { timingConfigOf } from "../../state";
import type { Persistence, Settings, Theme } from "../../state";
import type { LiveAnnouncement } from "../shared/LiveRegion";
import { NUMBER_ROWS } from "./number-rows";
import { groupLabel } from "./settings-model";
import type { SettingsContext, SettingsItem } from "./settings-model";
import { navGroup, navItems, navTitle } from "./settings-views";
import type { SettingsView } from "./settings-views";
import { stepIndex } from "./value-stepper";

export interface NumberEditorView {
  readonly label: string;
  /** The pending value as it reads, for example "5 wpm · 240 ms". */
  readonly value: string;
  /** The range in words, for example "4 to 20 units". */
  readonly range: string;
  readonly stepCount: number;
  /** Where the pending value sits in the Step_Set, 0 to stepCount − 1. */
  readonly position: number;
  readonly minLabel: string;
  readonly maxLabel: string;
  /** Timing rows: the Hold_Meter zones at the pending value (Timing_Preview). */
  readonly preview: EffectiveTiming | null;
  /** Text size: the pending scale for the sample line. */
  readonly textScale: number | null;
}

export interface SettingsSnapshot {
  readonly view: SettingsView;
  readonly title: string;
  /** The group name under the title, or null on the group list. */
  readonly subtitle: string | null;
  readonly items: readonly SettingsItem[];
  readonly index: number;
  readonly editor: NumberEditorView | null;
  readonly announcement: LiveAnnouncement;
  readonly activeSource: SwitchSource | null;
  readonly timing: EffectiveTiming;
  readonly now: number;
  readonly pressStartedAt: number | null;
  readonly speechUnavailable: boolean;
  readonly persistence: Persistence;
  readonly settings: Settings;
  /** The theme in force while the setting is empty. */
  readonly systemTheme: Theme;
}

export interface SnapshotInput {
  readonly view: SettingsView;
  readonly ctx: SettingsContext;
  readonly announcement: LiveAnnouncement;
  readonly timing: EffectiveTiming;
  readonly now: number;
  readonly pressStartedAt: number | null;
  readonly persistence: Persistence;
}

/** The value without its millisecond reading, for the ruler's two ends ("4 units", "1 wpm"). */
const endLabel = (text: string) => text.split(" · ")[0] ?? text;

function editorView(view: SettingsView, ctx: SettingsContext): NumberEditorView | null {
  if (view.kind !== "number") return null;
  const row = NUMBER_ROWS[view.row];
  const s = ctx.settings;
  const steps = row.steps(s);
  const first = steps[0];
  const last = steps.at(-1);
  const { change } = row.confirm(s, view.pending);
  const pendingTiming = change.timing;
  return {
    label: row.label,
    value: row.format(view.pending, s),
    range: row.range(s),
    stepCount: steps.length,
    position: Math.max(0, stepIndex(steps, view.pending)),
    minLabel: first === undefined ? "" : endLabel(row.format(first, s)),
    maxLabel: last === undefined ? "" : endLabel(row.format(last, s)),
    preview: pendingTiming ? effectiveTiming(timingConfigOf(pendingTiming), null) : null,
    textScale: change.textScale ?? null,
  };
}

export function buildSettingsSnapshot(input: SnapshotInput): SettingsSnapshot {
  const { view, ctx } = input;
  const group = navGroup(view);
  return {
    view,
    title: navTitle(view, ctx),
    subtitle: group === null ? null : groupLabel(group),
    items: navItems(view, ctx),
    index: view.kind === "number" ? 0 : view.index,
    editor: editorView(view, ctx),
    announcement: input.announcement,
    activeSource: ctx.usingSource,
    timing: input.timing,
    now: input.now,
    pressStartedAt: input.pressStartedAt,
    speechUnavailable: !ctx.speechAvailable,
    persistence: input.persistence,
    settings: ctx.settings,
    systemTheme: ctx.systemTheme,
  };
}
