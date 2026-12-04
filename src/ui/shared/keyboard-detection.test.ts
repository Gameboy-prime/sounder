import { describe, expect, it } from "vitest";
import type { DeviceInput } from "./keyboard-detection";
import { hasPhysicalKeyboard, welcomePrompt } from "./keyboard-detection";

function device(maxTouchPoints: number, matching: readonly string[]): DeviceInput {
  return { maxTouchPoints, matches: (query) => matching.includes(query) };
}

describe("the Welcome prompt", () => {
  it("names the space bar and the brass key on a device with a keyboard", () => {
    expect(welcomePrompt(true, "Space")).toBe("Press the space bar, or press the brass key");
  });

  it("names the operator's own key when it is not the space bar", () => {
    expect(welcomePrompt(true, "KeyF")).toBe("Press the F key, or press the brass key");
    expect(welcomePrompt(true, "ArrowUp")).toBe("Press the Arrow up key, or press the brass key");
  });

  it("names only the brass key on a touch device", () => {
    expect(welcomePrompt(false, "Space")).toBe("Press the brass key");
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
