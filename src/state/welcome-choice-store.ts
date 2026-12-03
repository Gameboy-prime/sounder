/**
 * The Welcome_Choice: whether the operator has chosen "Start talking" or "Learn Morse first"
 * (settings-and-learn Requirement 23.11). Once chosen, the first press on Welcome opens Compose.
 *
 * Stored as `{ version: 1, chosen }` under `sounder:v1:welcome`. Any other value, including a
 * damaged one, reads as no choice. If localStorage is missing or throws, the choice is kept in
 * memory for this page load.
 */

import { resolveStorage } from "./guarded-storage";

export const WELCOME_CHOICE_KEY = "sounder:v1:welcome";
export const WELCOME_CHOICE_VERSION = 1;

export type WelcomeChoice = "start" | "learn";

export interface WelcomeChoiceStore {
  get(): WelcomeChoice | null;
  set(choice: WelcomeChoice): void;
  /** Forgets the choice (Reset everything). */
  clear(): void;
}

/**
 * The choice in a stored value of any version, or null. Version 1 is the first shape; a later
 * shape adds its step here.
 */
export function migrateWelcomeChoice(value: unknown): WelcomeChoice | null {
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
    return null;
  }
}

/** Pass a Storage, or null for memory only. Defaults to localStorage, falling back to memory. */
export function createWelcomeChoiceStore(storage?: Storage | null): WelcomeChoiceStore {
  const resolved = resolveStorage(storage);
  let inMemory: WelcomeChoice | null | undefined;
  return {
    get() {
      if (inMemory !== undefined) return inMemory;
      if (!resolved) return null;
      try {
        return parseWelcomeChoice(resolved.getItem(WELCOME_CHOICE_KEY));
      } catch {
        return null;
      }
    },
    set(choice) {
      inMemory = choice;
      if (!resolved) return;
      try {
        resolved.setItem(
          WELCOME_CHOICE_KEY,
          JSON.stringify({ version: WELCOME_CHOICE_VERSION, chosen: choice }),
        );
      } catch {
        // Storage full or blocked: the choice still holds for this page load.
      }
    },
    clear() {
      inMemory = null;
      if (!resolved) return;
      try {
        resolved.removeItem(WELCOME_CHOICE_KEY);
      } catch {
        // Storage blocked: the in-memory value already reads as no choice.
      }
    },
  };
}
