/**
 * Settings and persisted state types.
 *
 * All timing values are stored in their natural units (ms or unit-multiples)
 * and validated against the ranges in morse-engine.md before use.
 */

import type { SoundMode } from "../speech/types";
import type { SwitchSource } from "../input/types";

export type KeyingMode = "one-switch" | "two-switch";

export type Theme = "telegraph" | "high-contrast" | "paper";

export interface TimingSettings {
  /** Base unit in ms. Default 240 (5 wpm). Range 60–1200. */
  unitMs: number;
  /** Long-hold threshold in units. Default 7. Range 4–20. */
  longHoldThresholdUnits: number;
  /** Letter pause in units. Default 4. Range 2–12. */
  letterPauseUnits: number;
  /** Word pause in units. Default 9. Range 6–30. Null = off. */
  wordPauseUnits: number | null;
  /** Minimum press in ms (bounce filter). Default 30 (blink: 250). Range 0–500. */
  minimumPressMs: number;
  /** Whether adaptive timing is enabled. */
  adaptiveEnabled: boolean;
}

export interface Settings {
  inputSource: SwitchSource;
  keyingMode: KeyingMode;
  timing: TimingSettings;
  voiceURI: string | null;
  soundMode: SoundMode;
  theme: Theme;
  /** Text size scale factor. 1 = default. Range 0.5–2.0. */
  textScale: number;
  reducedMotion: boolean;
  highContrast: boolean;
}

/** The settings the Compose screen reads. Later specs expose them in Settings. */
export interface ComposeSettings {
  soundMode: SoundMode;
  /** `voiceURI` of the chosen voice, or null for the browser default. */
  voiceURI: string | null;
  /** Text size scale. 1 is 100 percent. Range 0.5 to 2.0. */
  textScale: number;
  keyingMode: KeyingMode;
}

export interface ComposeSettingsStore {
  getSettings(): ComposeSettings;
  setSoundMode(mode: SoundMode): void;
  setVoiceURI(uri: string | null): void;
  setTextScale(scale: number): void;
  setKeyingMode(mode: KeyingMode): void;
  subscribe(listener: (settings: ComposeSettings) => void): () => void;
}
