/**
 * Settings_Store: Zustand with the persist middleware (settings-and-learn Requirements 9 and 10).
 *
 * Stored in localStorage under `sounder:v1:compose-settings`, version 2, through `guardedStorage`:
 * a newer stored version is left untouched and the defaults are used in memory; a read or write
 * that throws keeps the settings in memory and `persistence()` reports "memory-only". Anything
 * read back or set passes through `sanitiseSettings`. Writes are synchronous, so a change is
 * stored before the next animation frame.
 *
 * No React and no import from src/ui.
 */

import { createJSONStorage, persist } from "zustand/middleware";
import { createStore } from "zustand/vanilla";
import {
  NO_STORAGE,
  guardedStorage,
  newGuardFlags,
  persistenceOf,
  resolveStorage,
} from "./guarded-storage";
import {
  DEFAULT_SETTINGS,
  SETTINGS_KEY,
  SETTINGS_VERSION,
  migrateSettings,
  sanitiseSettings,
  withVoiceSoundDisplayReset,
} from "./settings";
import type { Settings, SettingsStore } from "./types";

/** Builds the store. Pass `storage` to use something other than localStorage, or null for memory only. */
export function createSettingsStore(storage?: Storage | null): SettingsStore {
  const resolved = resolveStorage(storage);
  const flags = newGuardFlags();
  const backing = resolved ? guardedStorage(resolved, SETTINGS_VERSION, flags) : NO_STORAGE;

  const store = createStore<Settings>()(
    persist((): Settings => DEFAULT_SETTINGS, {
      name: SETTINGS_KEY,
      version: SETTINGS_VERSION,
      storage: createJSONStorage<Settings>(() => backing),
      partialize: sanitiseSettings,
      migrate: (persisted) => migrateSettings(persisted),
      merge: (persisted) => sanitiseSettings(persisted),
    }),
  );

  function update(change: Partial<Settings>): void {
    store.setState(sanitiseSettings({ ...store.getState(), ...change }), true);
  }

  return {
    getSettings: () => store.getState(),
    update,
    setEnabledSources: (enabledSources) => update({ enabledSources }),
    setKeyingMode: (keyingMode) => update({ keyingMode }),
    setKeyboardKeys: (keyboardKeys) => update({ keyboardKeys }),
    setTiming: (timing) => update({ timing }),
    setAdaptiveEnabled: (adaptiveEnabled) => update({ adaptiveEnabled }),
    setVoiceURI: (voiceURI) => update({ voiceURI }),
    setVoiceRate: (voiceRate) => update({ voiceRate }),
    setVoicePitch: (voicePitch) => update({ voicePitch }),
    setSoundMode: (soundMode) => update({ soundMode }),
    setVolume: (volume) => update({ volume }),
    setVibration: (vibration) => update({ vibration }),
    setTheme: (theme) => update({ theme }),
    setTextScale: (textScale) => update({ textScale }),
    setReducedMotion: (reducedMotion) => update({ reducedMotion }),
    resetVoiceSoundDisplay: () => update(withVoiceSoundDisplayReset(store.getState())),
    subscribe: (listener) => store.subscribe((state) => listener(state)),
    persistence: () => persistenceOf(resolved, flags),
  };
}
