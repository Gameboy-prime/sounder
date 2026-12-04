/**
 * Settings types.
 *
 * Timing values are stored in their natural units (ms or units) and kept inside the ranges
 * `clampTimingConfig` enforces (morse-engine.md).
 */

import type { SoundMode } from "../speech/types";
import type { SwitchSource } from "../input/types";

export type KeyingMode = "one-switch" | "two-switch";

export type Theme = "telegraph" | "high-contrast" | "paper";

/** "system" follows `prefers-reduced-motion`. */
export type ReducedMotionSetting = "system" | "on" | "off";

/** Keyboard `event.code` values for each switch. All three differ. */
export interface KeyboardKeys {
  readonly primary: string;
  readonly dot: string;
  readonly dash: string;
}

/** The configured timing, one profile for every switch source; each source still adapts on its own. */
export interface TimingSettings {
  /** 60 to 1200 ms. */
  readonly unitMs: number;
  /** 4 to 20 units. */
  readonly longHoldThresholdUnits: number;
  /** 2 to 12 units. */
  readonly letterPauseUnits: number;
  /** 6 to 30 units, or null for Off. */
  readonly wordPauseUnits: number | null;
  /** 0 to 500 ms, always shorter than the dot/dash threshold (safe timing). */
  readonly minimumPressMs: number;
}

/** The switch sources a helper can turn on and off. Blink has no source yet. */
export type SettableSource = Exclude<SwitchSource, "blink">;

export interface Settings {
  /** In the fixed order keyboard, pointer, gamepad; never empty. */
  readonly enabledSources: readonly SettableSource[];
  readonly keyingMode: KeyingMode;
  readonly keyboardKeys: KeyboardKeys;
  readonly timing: TimingSettings;
  readonly adaptiveEnabled: boolean;
  /** `voiceURI` of the chosen voice, or null for the browser default. */
  readonly voiceURI: string | null;
  /** 0.5 to 2.0. */
  readonly voiceRate: number;
  /** 0.5 to 2.0. */
  readonly voicePitch: number;
  readonly soundMode: SoundMode;
  /** 0 to 1; shown as 0 to 100 percent. */
  readonly volume: number;
  readonly vibration: boolean;
  /** Null until the operator chooses: the App follows the system until then. */
  readonly theme: Theme | null;
  /** 1.0 to 2.0; 1 is 100 percent. */
  readonly textScale: number;
  readonly reducedMotion: ReducedMotionSetting;
}

export interface SettingsStore {
  getSettings(): Settings;
  /** Stores several fields at once, as one change; every field is sanitised. */
  update(change: Partial<Settings>): void;
  setEnabledSources(sources: readonly SettableSource[]): void;
  setKeyingMode(mode: KeyingMode): void;
  setKeyboardKeys(keys: KeyboardKeys): void;
  setTiming(timing: TimingSettings): void;
  setAdaptiveEnabled(on: boolean): void;
  setVoiceURI(uri: string | null): void;
  setVoiceRate(rate: number): void;
  setVoicePitch(pitch: number): void;
  setSoundMode(mode: SoundMode): void;
  setVolume(volume: number): void;
  setVibration(on: boolean): void;
  setTheme(theme: Theme | null): void;
  setTextScale(scale: number): void;
  setReducedMotion(mode: ReducedMotionSetting): void;
  /** Voice, Sound and Display back to their defaults; Input and Timing stay, so the switch keeps working. */
  resetVoiceSoundDisplay(): void;
  subscribe(listener: (settings: Settings) => void): () => void;
  /** "memory-only" when settings cannot be saved on this device. */
  persistence(): "saved" | "memory-only";
}
