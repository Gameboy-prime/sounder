import { describe, expect, it } from "vitest";
import { DEFAULT_TIMING } from "../../state";
import {
  WORD_PAUSE_STEPS,
  WPM_STEPS,
  minimumPressSteps,
  unitMsForWpm,
  withTimingValue,
} from "./step-sets";
import { stepValue } from "./value-stepper";

describe("step sets", () => {
  it("steps the unit from 1 wpm (1200 ms) to 20 wpm (60 ms), one word per minute faster each tap", () => {
    expect(WPM_STEPS[0]).toBe(1);
    expect(WPM_STEPS.at(-1)).toBe(20);
    expect(unitMsForWpm(WPM_STEPS[0] ?? 0)).toBe(1200);
    expect(unitMsForWpm(WPM_STEPS.at(-1) ?? 0)).toBe(60);
  });

  it("ends the word pause with Off, after 30 units", () => {
    expect(WORD_PAUSE_STEPS.at(-2)).toBe(30);
    expect(WORD_PAUSE_STEPS.at(-1)).toBe("off");
  });

  it("offers no minimum press that would make every press a hold", () => {
    expect(minimumPressSteps(60).at(-1)).toBe(110);
    expect(minimumPressSteps(240).at(-1)).toBe(470);
  });

  it("lowers the minimum press when a faster unit is confirmed, and says so", () => {
    const result = withTimingValue("unit", { ...DEFAULT_TIMING, minimumPressMs: 300 }, 20);
    expect(result.timing.unitMs).toBe(60);
    expect(result.timing.minimumPressMs).toBe(110);
    expect(result.adjusted).toBe(true);
  });

  it("moves a stored value between two steps to the next step above on the first tap", () => {
    expect(stepValue(WPM_STEPS, 4.8)).toBe(5);
  });
});
