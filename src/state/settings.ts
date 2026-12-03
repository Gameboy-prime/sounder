/**
 * Settings: defaults, the sanitiser and the migration (settings-and-learn Requirement 9).
 *
 * `sanitiseSettings` is the single gate for anything read back or written: each missing,
 * malformed or out-of-range field takes its default or its clamped value on its own, timing goes
 * through the engine's `clampTimingConfig`, and the minimum press is lowered when it would leave
 * no possible tap (Safe_Timing). It never throws.
 *
 * Pure: no React, no storage, no clock.
 */

import { clampTimingConfig, defaultTimingConfig } from "../engine";
import type { TimingConfig } from "../engine";
import type { SoundMode } from "../speech/types";
import type {
  KeyboardKeys,
  KeyingMode,
  ReducedMotionSetting,
  SettableSource,
  Settings,
  Theme,
  TimingSettings,
} from "./types";

export const SETTINGS_KEY = "sounder:v1:compose-settings";
/** Version 1 held sound mode, voice, text size and keying mode; version 2 holds every setting. */
export const SETTINGS_VERSION = 2;

export const TEXT_SCALE_MIN = 1;
export const TEXT_SCALE_MAX = 2;
export const VOICE_RANGE = { min: 0.5, max: 2 } as const;
/** The minimum press moves in steps of this many ms. */
export const MINIMUM_PRESS_STEP_MS = 10;

/** Keys a switch may never be: focus moves on Tab, Escape closes things, Enter is the carer's Stop alarm button. */
export const RESERVED_KEYS: readonly string[] = ["Tab", "Escape", "Enter", "NumpadEnter"];

export const SETTABLE_SOURCES: readonly SettableSource[] = ["keyboard", "pointer", "gamepad"];
const SOUND_MODES: readonly SoundMode[] = ["tone", "sounder", "off"];
const KEYING_MODES: readonly KeyingMode[] = ["one-switch", "two-switch"];
const THEMES: readonly Theme[] = ["telegraph", "high-contrast", "paper"];
const REDUCED_MOTION: readonly ReducedMotionSetting[] = ["system", "on", "off"];

const ENGINE_DEFAULTS = defaultTimingConfig("keyboard");

export const DEFAULT_TIMING: TimingSettings = {
  unitMs: ENGINE_DEFAULTS.unitMs,
  longHoldThresholdUnits: ENGINE_DEFAULTS.longHoldThresholdUnits,
  letterPauseUnits: ENGINE_DEFAULTS.letterPauseUnits,
  wordPauseUnits: ENGINE_DEFAULTS.wordPauseUnits,
  minimumPressMs: ENGINE_DEFAULTS.minimumPressMs,
};

export const DEFAULT_KEYBOARD_KEYS: KeyboardKeys = { primary: "Space", dot: "KeyF", dash: "KeyJ" };

export const DEFAULT_SETTINGS: Settings = {
  enabledSources: SETTABLE_SOURCES,
  keyingMode: "one-switch",
  keyboardKeys: DEFAULT_KEYBOARD_KEYS,
  timing: DEFAULT_TIMING,
  adaptiveEnabled: true,
  voiceURI: null,
  voiceRate: 1,
  voicePitch: 1,
  soundMode: "tone",
  volume: 1,
  vibration: true,
  theme: null,
  textScale: 1,
  reducedMotion: "system",
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function finite(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function member<T>(options: readonly T[], value: unknown, fallback: T): T {
  return options.find((option) => option === value) ?? fallback;
}

function rangeOr(value: unknown, min: number, max: number, fallback: number): number {
  const number = finite(value);
  return number === null ? fallback : clamp(number, min, max);
}

/** The dot/dash threshold the operator configures against, in ms. Not a setting of its own. */
export function dotDashThresholdMs(unitMs: number): number {
  return ENGINE_DEFAULTS.dotDashThresholdUnits * unitMs;
}

/** Safe_Timing: the minimum press is shorter than the dot/dash threshold, so a tap is possible. */
export function isSafeTiming(timing: Pick<TimingSettings, "unitMs" | "minimumPressMs">): boolean {
  return timing.minimumPressMs < dotDashThresholdMs(timing.unitMs);
}

/** The largest minimum press on the 10 ms grid that keeps Safe_Timing at `unitMs`. */
export function largestSafeMinimumPress(unitMs: number): number {
  const below = dotDashThresholdMs(unitMs) - 1;
  return Math.floor(below / MINIMUM_PRESS_STEP_MS) * MINIMUM_PRESS_STEP_MS;
}

/** Timing through `clampTimingConfig`, then Safe_Timing. */
export function sanitiseTiming(value: unknown): TimingSettings {
  const input = isRecord(value) ? value : {};
  const wordPause = input["wordPauseUnits"];
  const clamped = clampTimingConfig({
    unitMs: finite(input["unitMs"]) ?? DEFAULT_TIMING.unitMs,
    longHoldThresholdUnits:
      finite(input["longHoldThresholdUnits"]) ?? DEFAULT_TIMING.longHoldThresholdUnits,
    letterPauseUnits: finite(input["letterPauseUnits"]) ?? DEFAULT_TIMING.letterPauseUnits,
    wordPauseUnits:
      wordPause === null ? null : (finite(wordPause) ?? DEFAULT_TIMING.wordPauseUnits),
    minimumPressMs: finite(input["minimumPressMs"]) ?? DEFAULT_TIMING.minimumPressMs,
  });
  const minimumPressMs = isSafeTiming(clamped)
    ? clamped.minimumPressMs
    : largestSafeMinimumPress(clamped.unitMs);
  return {
    unitMs: clamped.unitMs,
    longHoldThresholdUnits: clamped.longHoldThresholdUnits,
    letterPauseUnits: clamped.letterPauseUnits,
    wordPauseUnits: clamped.wordPauseUnits,
    minimumPressMs,
  };
}

/** The engine configuration for the stored timing, the same for every switch source. */
export function timingConfigOf(timing: TimingSettings): TimingConfig {
  return clampTimingConfig({
    ...timing,
    dotDashThresholdUnits: ENGINE_DEFAULTS.dotDashThresholdUnits,
  });
}

function sanitiseSources(value: unknown): readonly SettableSource[] {
  if (!Array.isArray(value)) return DEFAULT_SETTINGS.enabledSources;
  const sources = SETTABLE_SOURCES.filter((source) => value.includes(source));
  // An empty list would leave no switch at all.
  return sources.length > 0 ? sources : DEFAULT_SETTINGS.enabledSources;
}

function usableKey(key: unknown): key is string {
  return typeof key === "string" && key !== "" && !RESERVED_KEYS.includes(key);
}

function sanitiseKeys(value: unknown): KeyboardKeys {
  if (!isRecord(value)) return DEFAULT_KEYBOARD_KEYS;
  const { primary, dot, dash } = value;
  if (!usableKey(primary) || !usableKey(dot) || !usableKey(dash)) return DEFAULT_KEYBOARD_KEYS;
  if (primary === dot || primary === dash || dot === dash) return DEFAULT_KEYBOARD_KEYS;
  return { primary, dot, dash };
}

/** Valid Settings from any value. Each invalid field takes its default; the others are kept. */
export function sanitiseSettings(value: unknown): Settings {
  const input = isRecord(value) ? value : {};
  const d = DEFAULT_SETTINGS;
  const voice = input["voiceURI"];
  const theme = input["theme"];
  return {
    enabledSources: sanitiseSources(input["enabledSources"]),
    keyingMode: member(KEYING_MODES, input["keyingMode"], d.keyingMode),
    keyboardKeys: sanitiseKeys(input["keyboardKeys"]),
    timing: sanitiseTiming(input["timing"]),
    adaptiveEnabled:
      typeof input["adaptiveEnabled"] === "boolean" ? input["adaptiveEnabled"] : d.adaptiveEnabled,
    voiceURI: typeof voice === "string" ? voice : null,
    voiceRate: rangeOr(input["voiceRate"], VOICE_RANGE.min, VOICE_RANGE.max, d.voiceRate),
    voicePitch: rangeOr(input["voicePitch"], VOICE_RANGE.min, VOICE_RANGE.max, d.voicePitch),
    soundMode: member(SOUND_MODES, input["soundMode"], d.soundMode),
    volume: rangeOr(input["volume"], 0, 1, d.volume),
    vibration: typeof input["vibration"] === "boolean" ? input["vibration"] : d.vibration,
    theme: theme === null ? null : member<Theme | null>(THEMES, theme, d.theme),
    textScale: rangeOr(input["textScale"], TEXT_SCALE_MIN, TEXT_SCALE_MAX, d.textScale),
    reducedMotion: member(REDUCED_MOTION, input["reducedMotion"], d.reducedMotion),
  };
}

/**
 * Settings_Migration from any earlier stored version. Version 1 (and the unversioned 0) held
 * sound mode, voice, text size and keying mode under the same names, so sanitising keeps them,
 * raises a text size below 100 percent to 100 percent and gives every new field its default.
 */
export function migrateSettings(persisted: unknown): Settings {
  return sanitiseSettings(persisted);
}

/** Voice, Sound and Display at their defaults, the rest kept (Reset everything, Decision 12). */
export function withVoiceSoundDisplayReset(settings: Settings): Settings {
  const d = DEFAULT_SETTINGS;
  return {
    ...settings,
    voiceURI: d.voiceURI,
    voiceRate: d.voiceRate,
    voicePitch: d.voicePitch,
    soundMode: d.soundMode,
    volume: d.volume,
    vibration: d.vibration,
    theme: d.theme,
    textScale: d.textScale,
    reducedMotion: d.reducedMotion,
  };
}
