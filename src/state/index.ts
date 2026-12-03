/**
 * Persisted state stores.
 *
 * Uses Zustand with the persist middleware. All keys live under "sounder:v1:*" in
 * localStorage. Shape changes require a migration.
 *
 * Implemented: compose settings (sound mode, voice, text size, keying mode).
 * Later specs: vocabulary, phrases, the rest of Settings.
 */

export type { ComposeSettings, ComposeSettingsStore, KeyingMode } from "./types";
export {
  COMPOSE_SETTINGS_KEY,
  COMPOSE_SETTINGS_VERSION,
  DEFAULT_COMPOSE_SETTINGS,
  TEXT_SCALE_MAX,
  TEXT_SCALE_MIN,
  createComposeSettingsStore,
  sanitiseSettings,
} from "./settings-store";
