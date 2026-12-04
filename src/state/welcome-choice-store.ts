/**
 * The welcome choice: whether the operator has chosen "Start talking" or "Learn Morse first".
 * Once chosen, the first press on Welcome opens Compose.
 *
 * Stored as `{ version: 1, chosen }` under `sounder:v1:welcome`. Any other value, including a
 * damaged one, reads as no choice. Where the device cannot save it, the choice holds for this
 * page load and `persistence()` says so.
 */

import { createValueStore } from "./guarded-storage";
import type { Persistence } from "./guarded-storage";

export const WELCOME_CHOICE_KEY = "sounder:v1:welcome";
const WELCOME_CHOICE_VERSION = 1;

export type WelcomeChoice = "start" | "learn";

export interface WelcomeChoiceStore {
  get(): WelcomeChoice | null;
  set(choice: WelcomeChoice): void;
  /** Forgets the choice (Reset everything). */
  clear(): void;
  persistence(): Persistence;
}

/**
 * The choice in a stored value of any version, or null. Version 1 is the first shape; a later
 * shape adds its step here.
 */
function migrateWelcomeChoice(value: unknown): WelcomeChoice | null {
  if (typeof value !== "object" || value === null) return null;
  const { version, chosen } = value as { version?: unknown; chosen?: unknown };
  if (version !== WELCOME_CHOICE_VERSION) return null;
  return chosen === "start" || chosen === "learn" ? chosen : null;
}

/** Reads a raw stored string. Never throws. */
export function parseWelcomeChoice(raw: string | null): WelcomeChoice | null {
  if (raw === null) return null;
  try {
    return migrateWelcomeChoice(JSON.parse(raw));
  } catch {
    // Damaged text reads as no choice, so the operator is simply asked again.
    return null;
  }
}

/** Pass a Storage, or null for memory only. Defaults to localStorage, falling back to memory. */
export function createWelcomeChoiceStore(storage?: Storage | null): WelcomeChoiceStore {
  const choice = createValueStore<WelcomeChoice | null>({
    key: WELCOME_CHOICE_KEY,
    version: WELCOME_CHOICE_VERSION,
    storage,
    empty: null,
    parse: parseWelcomeChoice,
    serialise: (chosen) => JSON.stringify({ version: WELCOME_CHOICE_VERSION, chosen }),
  });
  return {
    get: () => choice.get(),
    set: (next) => choice.set(next),
    clear: () => choice.clear(),
    persistence: () => choice.persistence(),
  };
}
