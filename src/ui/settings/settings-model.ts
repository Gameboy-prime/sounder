/**
 * The Settings groups and their rows: which rows each group shows, how each row reads (label on
 * the left, current value on the right), which rows are unavailable and why, and the options of
 * each choice row.
 * Kept in one file over 300 lines so the whole settings table is in one place.
 *
 * Pure: no React, no DOM, no store. The navigator (settings-nav.ts) decides what a gesture does.
 */

import type { SwitchSource } from "../../input";
import type { SettableSource, Settings, Theme } from "../../state";
import type { SoundMode } from "../../speech";
import { THEME_LABEL } from "../shared/display-preferences";
import { NUMBER_ROWS } from "./number-rows";
import type { NumberRowId } from "./number-rows";
import { keyName } from "../shared/key-name";
import { UI_WORDS } from "../shared/ui-words";
import { KEYBOARD_OFF, NO_VOICES, USING_THIS_SWITCH } from "./settings-text";

export type GroupId = "input" | "timing" | "voice" | "sound" | "display" | "data";
export type ChoiceRowId = "keying" | "voice" | "sound" | "theme" | "reduced-motion";
export type ToggleRowId = SettableSource | "adaptive" | "vibration";
export type KeyRowId = "primary" | "dot" | "dash";
export type ActionRowId =
  "reset-learned" | "test-voice" | "clear-log" | "clear-learned" | "reset-all";
export type DataAction = Extract<ActionRowId, "clear-log" | "clear-learned" | "reset-all">;

export type SettingRow =
  | { readonly kind: "choice"; readonly id: ChoiceRowId }
  | { readonly kind: "toggle"; readonly id: ToggleRowId }
  | { readonly kind: "number"; readonly id: NumberRowId }
  | { readonly kind: "key"; readonly id: KeyRowId }
  | { readonly kind: "action"; readonly id: ActionRowId };

interface VoiceOption {
  readonly uri: string;
  readonly label: string;
}

/** What the rows depend on besides the settings themselves. */
export interface SettingsContext {
  readonly settings: Settings;
  readonly voices: readonly VoiceOption[];
  readonly speechAvailable: boolean;
  readonly vibrationSupported: boolean;
  /** The source of the press being read, which cannot turn itself off. */
  readonly usingSource: SwitchSource | null;
  /** The theme in force while the setting is empty. */
  readonly systemTheme: Theme;
}

/** A scan item on the Settings screen: a row, an option, a group, or Back. */
export interface SettingsItem {
  readonly id: string;
  readonly label: string;
  readonly kind: "setting" | "back" | "confirm" | "cancel";
  readonly value?: string;
  readonly unavailable?: string;
  /** A Theme option shows a Swatch of that theme. */
  readonly swatch?: Theme;
}

export interface OptionItem extends SettingsItem {
  readonly apply: Partial<Settings>;
}

export const GROUPS: readonly { readonly id: GroupId; readonly label: string }[] = [
  { id: "input", label: "Input" },
  { id: "timing", label: "Timing" },
  { id: "voice", label: "Voice" },
  { id: "sound", label: "Sound" },
  { id: "display", label: "Display" },
  { id: "data", label: "Data" },
];

export const BACK_ITEM: SettingsItem = { id: "back", label: UI_WORDS.back, kind: "back" };

const SOURCE_LABEL: Readonly<Record<SettableSource, string>> = {
  keyboard: "Keyboard",
  pointer: "Screen key",
  gamepad: "Game controller",
};

const ACTION_LABEL: Readonly<Record<ActionRowId, string>> = {
  "reset-learned": "Reset learned timing",
  "test-voice": "Test voice",
  "clear-log": "Clear conversation log",
  "clear-learned": "Clear learned words",
  "reset-all": "Reset everything",
};

const KEY_LABEL: Readonly<Record<KeyRowId, string>> = {
  primary: "Switch key",
  dot: "Dot key",
  dash: "Dash key",
};

const CHOICE_LABEL: Readonly<Record<ChoiceRowId, string>> = {
  keying: "Keying",
  voice: "Voice",
  sound: "Sound",
  theme: "Theme",
  "reduced-motion": "Reduced motion",
};

const SOUND_LABEL: Readonly<Record<SoundMode, string>> = {
  tone: "Tone",
  sounder: "Sounder",
  off: "Off",
};

const MOTION_LABEL = { system: "Follow system", on: "On", off: "Off" } as const;
const onOff = (on: boolean) => (on ? "On" : "Off");

export function groupLabel(group: GroupId): string {
  return GROUPS.find((g) => g.id === group)?.label ?? "";
}

/** The rows of a group, in scan order, before its Back item. */
export function groupRows(group: GroupId, context: SettingsContext): readonly SettingRow[] {
  switch (group) {
    case "input": {
      const keys: KeyRowId[] =
        context.settings.keyingMode === "one-switch" ? ["primary"] : ["dot", "dash"];
      return [
        { kind: "toggle", id: "keyboard" },
        { kind: "toggle", id: "pointer" },
        { kind: "toggle", id: "gamepad" },
        { kind: "choice", id: "keying" },
        ...keys.map((id) => ({ kind: "key" as const, id })),
      ];
    }
    case "timing":
      return [
        ...(["unit", "long-hold", "letter-pause", "word-pause", "minimum-press"] as const).map(
          (id) => ({ kind: "number" as const, id }),
        ),
        { kind: "toggle", id: "adaptive" },
        { kind: "action", id: "reset-learned" },
      ];
    case "voice":
      return [
        { kind: "choice", id: "voice" },
        { kind: "number", id: "voice-rate" },
        { kind: "number", id: "voice-pitch" },
        { kind: "action", id: "test-voice" },
      ];
    case "sound":
      return [
        { kind: "choice", id: "sound" },
        { kind: "number", id: "volume" },
        ...(context.vibrationSupported
          ? [{ kind: "toggle" as const, id: "vibration" as const }]
          : []),
      ];
    case "display":
      return [
        { kind: "choice", id: "theme" },
        { kind: "number", id: "text-size" },
        { kind: "choice", id: "reduced-motion" },
      ];
    case "data":
      return (["clear-log", "clear-learned", "reset-all"] as const).map((id) => ({
        kind: "action" as const,
        id,
      }));
  }
}

function voiceLabel(context: SettingsContext): string {
  const uri = context.settings.voiceURI;
  if (uri === null) return "Browser default";
  return context.voices.find((voice) => voice.uri === uri)?.label ?? "Browser default";
}

function choiceValue(id: ChoiceRowId, context: SettingsContext): string {
  const s = context.settings;
  switch (id) {
    case "keying":
      return s.keyingMode === "one-switch" ? "One switch" : "Two switches";
    case "voice":
      return voiceLabel(context);
    case "sound":
      return SOUND_LABEL[s.soundMode];
    case "theme":
      return s.theme === null
        ? `${THEME_LABEL[context.systemTheme]} (system)`
        : THEME_LABEL[s.theme];
    case "reduced-motion":
      return MOTION_LABEL[s.reducedMotion];
  }
}

function toggleValue(id: ToggleRowId, s: Settings): boolean {
  if (id === "adaptive") return s.adaptiveEnabled;
  if (id === "vibration") return s.vibration;
  return s.enabledSources.includes(id);
}

/** Why a row cannot be chosen right now, or undefined when it can. */
export function rowUnavailable(row: SettingRow, context: SettingsContext): string | undefined {
  const s = context.settings;
  if (row.kind === "toggle" && row.id === context.usingSource && toggleValue(row.id, s)) {
    return USING_THIS_SWITCH;
  }
  if (row.kind === "key" && !s.enabledSources.includes("keyboard")) return KEYBOARD_OFF;
  if (
    !context.speechAvailable &&
    ((row.kind === "choice" && row.id === "voice") ||
      (row.kind === "action" && row.id === "test-voice"))
  ) {
    return NO_VOICES;
  }
  return undefined;
}

export function rowLabel(row: SettingRow): string {
  switch (row.kind) {
    case "choice":
      return CHOICE_LABEL[row.id];
    case "toggle":
      if (row.id === "adaptive") return "Adaptive timing";
      if (row.id === "vibration") return "Vibration";
      return SOURCE_LABEL[row.id];
    case "number":
      return NUMBER_ROWS[row.id].label;
    case "key":
      return KEY_LABEL[row.id];
    case "action":
      return ACTION_LABEL[row.id];
  }
}

function rowValue(row: SettingRow, context: SettingsContext): string | undefined {
  const s = context.settings;
  switch (row.kind) {
    case "choice":
      return choiceValue(row.id, context);
    case "toggle":
      return onOff(toggleValue(row.id, s));
    case "number": {
      const number = NUMBER_ROWS[row.id];
      return number.format(number.read(s), s);
    }
    case "key":
      return keyName(s.keyboardKeys[row.id]);
    case "action":
      return undefined;
  }
}

function rowId(row: SettingRow): string {
  return `${row.kind}-${row.id}`;
}

export function rowItem(row: SettingRow, context: SettingsContext): SettingsItem {
  const value = rowValue(row, context);
  const unavailable = rowUnavailable(row, context);
  return {
    id: rowId(row),
    label: rowLabel(row),
    kind: "setting",
    ...(value === undefined ? {} : { value }),
    ...(unavailable === undefined ? {} : { unavailable }),
  };
}

/** The options of a choice row, in scan order, before its Back item. */
export function choiceOptions(id: ChoiceRowId, context: SettingsContext): readonly OptionItem[] {
  const option = (
    key: string,
    label: string,
    apply: Partial<Settings>,
    swatch?: Theme,
  ): OptionItem => ({
    id: `option-${key}`,
    label,
    kind: "setting",
    apply,
    ...(swatch ? { swatch } : {}),
  });
  switch (id) {
    case "keying":
      return [
        option("one-switch", "One switch", { keyingMode: "one-switch" }),
        option("two-switch", "Two switches", { keyingMode: "two-switch" }),
      ];
    case "voice":
      return [
        option("default", "Browser default", { voiceURI: null }),
        ...context.voices.map((voice, i) =>
          option(`voice-${i}`, voice.label, { voiceURI: voice.uri }),
        ),
      ];
    case "sound":
      return (["tone", "sounder", "off"] as const).map((mode) =>
        option(mode, SOUND_LABEL[mode], { soundMode: mode }),
      );
    case "theme":
      return (["telegraph", "high-contrast", "paper"] as const).map((theme) =>
        option(theme, THEME_LABEL[theme], { theme }, theme),
      );
    case "reduced-motion":
      return (["system", "on", "off"] as const).map((mode) =>
        option(mode, MOTION_LABEL[mode], { reducedMotion: mode }),
      );
  }
}

/** Which option is the current one, so its option list opens with it highlighted. */
export function currentOptionIndex(id: ChoiceRowId, context: SettingsContext): number {
  const s = context.settings;
  const index = choiceOptions(id, context).findIndex((option) =>
    Object.entries(option.apply).every(([key, value]) => s[key as keyof Settings] === value),
  );
  return Math.max(0, index);
}

export function toggledChange(id: ToggleRowId, s: Settings): Partial<Settings> {
  if (id === "adaptive") return { adaptiveEnabled: !s.adaptiveEnabled };
  if (id === "vibration") return { vibration: !s.vibration };
  const on = s.enabledSources.includes(id);
  return {
    enabledSources: on
      ? s.enabledSources.filter((source) => source !== id)
      : [...s.enabledSources, id],
  };
}
