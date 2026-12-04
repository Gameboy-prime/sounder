import { isEditable } from "./keyboard-source";

/** The parts of a keydown event this check reads. */
interface StrayKeyEvent {
  code?: unknown;
  key?: unknown;
  repeat?: unknown;
  ctrlKey?: unknown;
  metaKey?: unknown;
  altKey?: unknown;
  defaultPrevented?: unknown;
  target?: unknown;
}

/** Keys that are not printable but that people press expecting something to happen. */
const EXPECTED_TO_ACT = new Set(["Enter", "Backspace"]);

/**
 * Whether a keydown is a key a keyboard user may have pressed expecting Sounder to answer,
 * and which Sounder does not listen to: a printable key, Enter or Backspace that is not one of
 * `listensTo`.
 *
 * Never a stray key: Tab and Shift-Tab (helpers move focus), modifier keys, function keys,
 * Escape, arrows and the like, any key held with Ctrl, Alt or the Meta key (a shortcut of the
 * browser or the system), auto-repeat, a key in a text field, and a key something else already
 * handled (`defaultPrevented`). It only reads the event: it never prevents or delays one.
 */
export function isStrayKey(raw: unknown, listensTo: readonly string[]): boolean {
  if (typeof raw !== "object" || raw === null) return false;
  const event = raw as StrayKeyEvent;
  if (typeof event.code !== "string" || typeof event.key !== "string") return false;
  if (event.repeat === true || event.defaultPrevented === true) return false;
  if (event.ctrlKey === true || event.metaKey === true || event.altKey === true) return false;
  if (isEditable(event.target) || listensTo.includes(event.code)) return false;
  // `key` is one character for every printable key, a space included.
  return event.key.length === 1 || EXPECTED_TO_ACT.has(event.key);
}
