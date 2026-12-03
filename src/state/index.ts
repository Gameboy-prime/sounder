/**
 * Persisted state stores.
 *
 * Uses Zustand with the persist middleware. All keys live under
 * "sounder:v1:*" in localStorage. Shape changes require a migration.
 *
 * Stores to implement:
 *   settings-store   — input source, keying mode, timing, voice, sound, theme, text size, motion
 *   vocabulary-store — operator's own words added to the suggestion list
 *   phrases-store    — quick phrases ("Yes", "No", "I need help", "I am in pain")
 */

export type {} from "./types";
