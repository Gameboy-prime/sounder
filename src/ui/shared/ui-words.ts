/**
 * The fixed words for leaving, so every list ends with the word its kind prescribes and the same
 * action is never called two things.
 *
 * - Back: leaves a screen or a list that has nothing unsaved (Settings, Phrases, Learn, About,
 *   the guide, a submenu).
 * - Cancel: leaves a confirmation or an editor with no change made.
 * - Close: ends the Compose action menu, a panel over a screen that stays where it is.
 */
export const UI_WORDS = {
  back: "Back",
  cancel: "Cancel",
  close: "Close",
} as const;
