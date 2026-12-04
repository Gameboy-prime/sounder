import { describe, it, expect } from "vitest";
import { classify } from "./classifier.js";
import type { TimingConfig } from "./types.js";

const BASE_CONFIG: TimingConfig = {
  unitMs: 100,
  dotDashThresholdUnits: 2, // dot/dash boundary at 200 ms
  longHoldThresholdUnits: 7, // long-hold at 700 ms
  letterPauseUnits: 4,
  wordPauseUnits: 9,
  minimumPressMs: 30,
};

describe("classify", () => {
  it("returns 'ignored' for duration 0 (below minimum)", () => {
    expect(classify(0, BASE_CONFIG)).toBe("ignored");
  });

  it("returns 'ignored' for duration strictly less than minimumPressMs", () => {
    expect(classify(29, BASE_CONFIG)).toBe("ignored");
  });

  it("returns 'dot' for duration equal to minimumPressMs (lower inclusive boundary)", () => {
    expect(classify(30, BASE_CONFIG)).toBe("dot");
  });

  it("returns 'dot' for a typical short press", () => {
    expect(classify(80, BASE_CONFIG)).toBe("dot");
  });

  it("returns 'dot' for duration just below dot/dash threshold", () => {
    expect(classify(199, BASE_CONFIG)).toBe("dot");
  });

  it("returns 'dash' for duration equal to dot/dash threshold (lower inclusive boundary)", () => {
    // dotDashThresholdUnits × unitMs = 200 ms
    expect(classify(200, BASE_CONFIG)).toBe("dash");
  });

  it("returns 'dash' for a typical medium press", () => {
    expect(classify(350, BASE_CONFIG)).toBe("dash");
  });

  it("returns 'dash' for duration just below long-hold threshold", () => {
    expect(classify(699, BASE_CONFIG)).toBe("dash");
  });

  it("returns 'long-hold' for duration equal to long-hold threshold", () => {
    // longHoldThresholdUnits × unitMs = 700 ms
    expect(classify(700, BASE_CONFIG)).toBe("long-hold");
  });

  it("returns 'long-hold' for a very long press", () => {
    expect(classify(5000, BASE_CONFIG)).toBe("long-hold");
  });

  it("respects minimumPressMs of 0 (all presses count)", () => {
    const config: TimingConfig = { ...BASE_CONFIG, minimumPressMs: 0 };
    expect(classify(0, config)).toBe("dot");
    expect(classify(1, config)).toBe("dot");
  });

  it("scales with unitMs", () => {
    // unitMs = 200 → dotDash threshold = 400 ms
    const config: TimingConfig = { ...BASE_CONFIG, unitMs: 200 };
    expect(classify(300, config)).toBe("dot");
    expect(classify(400, config)).toBe("dash");
  });
});
