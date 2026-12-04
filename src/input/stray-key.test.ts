import { describe, expect, it } from "vitest";
import { isStrayKey } from "./stray-key";

const SPACE = ["Space"];

function key(code: string, keyValue: string, extra: Record<string, unknown> = {}) {
  return { code, key: keyValue, repeat: false, defaultPrevented: false, ...extra };
}

describe("which keys count as a stray key", () => {
  it("counts a letter, a digit, a punctuation mark, Enter and Backspace", () => {
    expect(isStrayKey(key("KeyA", "a"), SPACE)).toBe(true);
    expect(isStrayKey(key("KeyA", "A", { shiftKey: true }), SPACE)).toBe(true);
    expect(isStrayKey(key("Digit4", "4"), SPACE)).toBe(true);
    expect(isStrayKey(key("Comma", ","), SPACE)).toBe(true);
    expect(isStrayKey(key("Enter", "Enter"), SPACE)).toBe(true);
    expect(isStrayKey(key("NumpadEnter", "Enter"), SPACE)).toBe(true);
    expect(isStrayKey(key("Backspace", "Backspace"), SPACE)).toBe(true);
  });

  it("counts the space bar when the operator's switch key is another key", () => {
    expect(isStrayKey(key("Space", " "), ["KeyG"])).toBe(true);
  });

  it("does not count the switch key, in one-switch or two-switch mode", () => {
    expect(isStrayKey(key("Space", " "), SPACE)).toBe(false);
    expect(isStrayKey(key("KeyF", "f"), ["KeyF", "KeyJ"])).toBe(false);
    expect(isStrayKey(key("Enter", "Enter"), ["Enter"])).toBe(false);
  });

  it("leaves Tab and Shift-Tab to the helper who moves focus", () => {
    expect(isStrayKey(key("Tab", "Tab"), SPACE)).toBe(false);
    expect(isStrayKey(key("Tab", "Tab", { shiftKey: true }), SPACE)).toBe(false);
  });

  it("ignores modifier keys, function keys, Escape and the arrows", () => {
    for (const [code, value] of [
      ["ShiftLeft", "Shift"],
      ["ControlLeft", "Control"],
      ["AltLeft", "Alt"],
      ["MetaLeft", "Meta"],
      ["CapsLock", "CapsLock"],
      ["F1", "F1"],
      ["F12", "F12"],
      ["Escape", "Escape"],
      ["ArrowUp", "ArrowUp"],
      ["Delete", "Delete"],
      ["Home", "Home"],
    ] as const) {
      expect(isStrayKey(key(code, value), SPACE), code).toBe(false);
    }
  });

  it("ignores a shortcut held with Ctrl, Alt or the Meta key", () => {
    expect(isStrayKey(key("KeyR", "r", { ctrlKey: true }), SPACE)).toBe(false);
    expect(isStrayKey(key("KeyL", "l", { metaKey: true }), SPACE)).toBe(false);
    expect(isStrayKey(key("KeyD", "d", { altKey: true }), SPACE)).toBe(false);
  });

  it("ignores auto-repeat, a key something else handled and a key typed in a text field", () => {
    expect(isStrayKey(key("KeyA", "a", { repeat: true }), SPACE)).toBe(false);
    expect(isStrayKey(key("KeyA", "a", { defaultPrevented: true }), SPACE)).toBe(false);
    expect(isStrayKey(key("KeyA", "a", { target: { tagName: "INPUT" } }), SPACE)).toBe(false);
  });

  it("ignores an event that carries no key", () => {
    expect(isStrayKey({}, SPACE)).toBe(false);
    expect(isStrayKey(null, SPACE)).toBe(false);
  });
});
