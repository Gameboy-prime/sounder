import { describe, expect, it } from "vitest";
import type { DeviceInput, PressControl } from "./keyboard-detection";
import {
  DEFAULT_PRESS_CONTROL,
  emptyTapeText,
  firstLetterPrompt,
  hasPhysicalKeyboard,
  keyLine,
  pressWords,
  resolvePressControl,
  strayKeyNotice,
  welcomePrompt,
} from "./keyboard-detection";

function device(maxTouchPoints: number, matching: readonly string[]): DeviceInput {
  return { maxTouchPoints, matches: (query) => matching.includes(query) };
}

const KEYS = { primary: "Space", dot: "KeyF", dash: "KeyJ" } as const;

function control(
  hasKeyboard: boolean,
  activeSource: Parameters<typeof resolvePressControl>[0]["activeSource"] = null,
  overrides: Partial<Parameters<typeof resolvePressControl>[0]> = {},
): PressControl {
  return resolvePressControl({
    hasKeyboard,
    activeSource,
    keys: KEYS,
    keyingMode: "one-switch",
    ...overrides,
  });
}

const KEYBOARD = control(true);
const TOUCH = control(false);
const CONTROLLER = control(true, "gamepad");

describe("what to press, by device", () => {
  it("tells a keyboard user to press the space bar or click the brass key", () => {
    expect(welcomePrompt(KEYBOARD)).toBe("Press the space bar, or click the brass key");
    expect(keyLine(KEYBOARD)).toBe("Space bar or click");
    expect(firstLetterPrompt(KEYBOARD)).toBe("Press the space bar once for E");
    expect(emptyTapeText(KEYBOARD)).toBe("Press the space bar. Your dots print here.");
  });

  it("uses the operator's own key in place of the space bar", () => {
    const own = control(true, null, { keys: { ...KEYS, primary: "KeyG" } });
    expect(welcomePrompt(own)).toBe("Press the G key, or click the brass key");
    expect(keyLine(own)).toBe("G or click");
    expect(firstLetterPrompt(own)).toBe("Press the G key once for E");
    expect(welcomePrompt(control(true, null, { keys: { ...KEYS, primary: "Enter" } }))).toBe(
      "Press the Enter key, or click the brass key",
    );
  });

  it("tells a touch-only device to touch the key", () => {
    expect(welcomePrompt(TOUCH)).toBe("Touch the brass key");
    expect(keyLine(TOUCH)).toBe("Touch");
    expect(firstLetterPrompt(TOUCH)).toBe("Touch the key once for E");
    expect(emptyTapeText(TOUCH)).toBe("Touch the key. Your dots print here.");
  });

  it("calls a game controller or a switch 'your switch' and adds nothing to the key", () => {
    expect(keyLine(CONTROLLER)).toBeNull();
    expect(keyLine(control(true, "blink"))).toBeNull();
    expect(firstLetterPrompt(CONTROLLER)).toBe("Press your switch once for E");
    expect(emptyTapeText(CONTROLLER)).toBe("Press your switch. Your dots print here.");
  });

  it("keeps naming the keyboard on a touch device once a key has been used", () => {
    expect(control(false, "keyboard").kind).toBe("keyboard");
    expect(control(false, "pointer").kind).toBe("touch");
    expect(control(true, "pointer").kind).toBe("keyboard");
  });

  it("names the target of a hold the same way as the press", () => {
    expect(pressWords(KEYBOARD).target).toBe("the space bar");
    expect(pressWords(TOUCH).target).toBe("the key");
    expect(pressWords(CONTROLLER).target).toBe("your switch");
  });

  it("names the dot and dash keys in two-switch mode and says nothing false about one key", () => {
    const two = control(true, null, { keyingMode: "two-switch" });
    expect(keyLine(two)).toBe("F or J");
    expect(welcomePrompt(two)).toBe("Press the F or J key, or click the brass key");
    expect(pressWords(two).target).toBe("your switch");
  });

  it("defaults to the space bar where no settings are given", () => {
    expect(DEFAULT_PRESS_CONTROL).toEqual(KEYBOARD);
  });
});

describe("the stray-key line", () => {
  it("names the space bar and says how to go on", () => {
    expect(strayKeyNotice(["Space"])).toBe(
      "Sounder listens to the space bar only. Press it, or click the brass key.",
    );
  });

  it("names the operator's own key", () => {
    expect(strayKeyNotice(["KeyF"])).toBe(
      "Sounder listens to the F key only. Press it, or click the brass key.",
    );
  });

  it("names both keys in two-switch mode", () => {
    expect(strayKeyNotice(["KeyF", "KeyJ"])).toBe(
      "Sounder listens to the F and J keys only. Press one of them.",
    );
  });
});

describe("keyboard detection", () => {
  it("assumes a keyboard on a desktop with a mouse", () => {
    expect(hasPhysicalKeyboard(device(0, ["(pointer: fine)", "(hover: hover)"]))).toBe(true);
  });

  it("assumes a keyboard on a laptop with a touch screen", () => {
    expect(hasPhysicalKeyboard(device(10, ["(pointer: fine)", "(hover: hover)"]))).toBe(true);
  });

  it("finds no keyboard on a phone or a tablet", () => {
    expect(hasPhysicalKeyboard(device(5, ["(pointer: coarse)"]))).toBe(false);
  });

  it("assumes a keyboard when the device cannot say what it has", () => {
    expect(hasPhysicalKeyboard(device(0, []))).toBe(true);
  });
});
