/**
 * Compose settings store: Zustand with the persist middleware.
 *
 * Stored in localStorage under `sounder:v1:compose-settings`. Anything read back is
 * passed through `sanitiseSettings`, so a missing, malformed or out-of-range value falls
 * back to its default field by field and never throws.
 *
 * No React and no import from src/ui.
 */

import { createJSONStorage, persist } from "zustand/middleware";
import { createStore } from "zustand/vanilla";
import type { SoundMode } from "../speech/types";
import type { ComposeSettings, ComposeSettingsStore, KeyingMode } from "./types";

export const COMPOSE_SETTINGS_KEY = "sounder:v1:compose-settings";
export const COMPOSE_SETTINGS_VERSION = 1;
export const TEXT_SCALE_MIN = 0.5;
export const TEXT_SCALE_MAX = 2.0;

export const DEFAULT_COMPOSE_SETTINGS: ComposeSettings = {
  soundMode: "tone",
  voiceURI: null,
  textScale: 1,
  keyingMode: "one-switch",
};

const SOUND_MODES: readonly SoundMode[] = ["tone", "sounder", "off"];
const KEYING_MODES: readonly KeyingMode[] = ["one-switch", "two-switch"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Returns valid settings from any value. Invalid fields take their defaults. */
export function sanitiseSettings(value: unknown): ComposeSettings {
  const input = isRecord(value) ? value : {};
  const soundMode = SOUND_MODES.find((mode) => mode === input["soundMode"]);
  const keyingMode = KEYING_MODES.find((mode) => mode === input["keyingMode"]);
  const scale = input["textScale"];
  const voice = input["voiceURI"];
  return {
    soundMode: soundMode ?? DEFAULT_COMPOSE_SETTINGS.soundMode,
    voiceURI: typeof voice === "string" ? voice : null,
    textScale:
      typeof scale === "number" && Number.isFinite(scale)
        ? Math.min(TEXT_SCALE_MAX, Math.max(TEXT_SCALE_MIN, scale))
        : DEFAULT_COMPOSE_SETTINGS.textScale,
    keyingMode: keyingMode ?? DEFAULT_COMPOSE_SETTINGS.keyingMode,
  };
}

function pick(state: ComposeSettings): ComposeSettings {
  return {
    soundMode: state.soundMode,
    voiceURI: state.voiceURI,
    textScale: state.textScale,
    keyingMode: state.keyingMode,
  };
}

/** Builds the store. Pass `storage` to use something other than localStorage. */
export function createComposeSettingsStore(storage?: Storage | null): ComposeSettingsStore {
  const resolved: Storage | null =
    storage !== undefined ? storage : typeof localStorage === "undefined" ? null : localStorage;

  const store = createStore<ComposeSettings>()(
    persist((): ComposeSettings => ({ ...DEFAULT_COMPOSE_SETTINGS }), {
      name: COMPOSE_SETTINGS_KEY,
      version: COMPOSE_SETTINGS_VERSION,
      storage: resolved ? createJSONStorage<ComposeSettings>(() => resolved) : undefined,
      partialize: pick,
      // Version 1 is the first shape. A later shape change adds its step here.
      migrate: (persisted) => sanitiseSettings(persisted),
      merge: (persisted, current) => ({ ...current, ...sanitiseSettings(persisted) }),
    }),
  );

  return {
    getSettings: () => pick(store.getState()),
    setSoundMode: (soundMode) => store.setState(sanitiseSettings({ ...store.getState(), soundMode })),
    setVoiceURI: (voiceURI) => store.setState({ voiceURI }),
    setTextScale: (textScale) => store.setState(sanitiseSettings({ ...store.getState(), textScale })),
    setKeyingMode: (keyingMode) => store.setState(sanitiseSettings({ ...store.getState(), keyingMode })),
    subscribe: (listener) => store.subscribe((state) => listener(pick(state))),
  };
}
