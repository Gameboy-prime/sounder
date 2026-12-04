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

/**
 * The fixed words for what the operator presses, so the same control is never called two
 * things. Every line that says what to press builds on these (see `keyboard-detection.ts`).
 *
 * - the brass key: the plate on the screen. A keyboard user clicks it, a touch user touches it.
 * - the key: the same plate, once a line has already said "brass".
 * - your switch: a game controller button, a blink or an accessibility switch, where Sounder
 *   cannot name the control.
 */
export const CONTROL_WORDS = {
  press: "Press",
  touch: "Touch",
  click: "click",
  brassKey: "the brass key",
  key: "the key",
  yourSwitch: "your switch",
} as const;
