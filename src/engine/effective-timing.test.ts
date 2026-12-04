/**
 * Example tests for effectiveTiming: the pause floor, the adaptive estimate and the limits.
 */

import { describe, it, expect } from "vitest";
import { effectiveTiming } from "./effective-timing.js";
import { clampTimingConfig, defaultTimingConfig } from "./config.js";
import type { AdaptiveState } from "./types.js";

const config = defaultTimingConfig("keyboard"); // unit 240 ms, 2 / 7 / 4 / 9 units, 30 ms

function calibrated(unitEstimate: number, threshold: number): AdaptiveState {
  return { history: [], unitEstimate, threshold, calibrated: true };
}

describe("effectiveTiming", () => {
  it("returns the configured timings when adaptation is off", () => {
    expect(effectiveTiming(config, null)).toEqual({
      unitMs: 240,
      dotDashThresholdMs: 480,
      longHoldThresholdMs: 1680,
      letterPauseMs: 960,
      wordPauseMs: 2160,
      minimumPressMs: 30,
    });
  });

  it("returns the configured timings while the adaptive state is uncalibrated", () => {
    const uncalibrated: AdaptiveState = {
      history: [100, 110, 120],
      unitEstimate: 120,
      threshold: 208,
      calibrated: false,
    };
    expect(effectiveTiming(config, uncalibrated)).toEqual(effectiveTiming(config, null));
  });

  it("reads presses at a faster operator's speed but keeps the pauses at their configured values", () => {
    expect(effectiveTiming(config, calibrated(120, 208))).toEqual({
      unitMs: 120,
      dotDashThresholdMs: 208,
      longHoldThresholdMs: 1680,
      letterPauseMs: 960,
      wordPauseMs: 2160,
      minimumPressMs: 30,
    });
  });

  it("lengthens the long hold and the pauses for a slower operator", () => {
    const timing = effectiveTiming(config, calibrated(480, 830));
    expect(timing.unitMs).toBe(480);
    expect(timing.dotDashThresholdMs).toBe(830);
    expect(timing.longHoldThresholdMs).toBe(3360);
    expect(timing.letterPauseMs).toBe(1920);
    expect(timing.wordPauseMs).toBe(4320);
  });

  it("keeps the word pause off when it is off in the config", () => {
    const noWordPause = clampTimingConfig({ ...config, wordPauseUnits: null });
    expect(effectiveTiming(noWordPause, null).wordPauseMs).toBeNull();
    expect(effectiveTiming(noWordPause, calibrated(120, 208)).wordPauseMs).toBeNull();
    expect(effectiveTiming(noWordPause, calibrated(480, 830)).wordPauseMs).toBeNull();
  });

  it("regression (Property 15 counter-example against the old scaling): a 60 ms estimate under a 1200 ms unit keeps the configured pauses", () => {
    const slowConfig = clampTimingConfig({
      unitMs: 1200,
      dotDashThresholdUnits: 0.01,
      longHoldThresholdUnits: 4,
      letterPauseUnits: 2,
      wordPauseUnits: null,
      minimumPressMs: 500,
    });
    const timing = effectiveTiming(slowConfig, calibrated(60, 66));
    expect(timing.unitMs).toBe(60);
    expect(timing.dotDashThresholdMs).toBe(66);
    expect(timing.longHoldThresholdMs).toBe(4800);
    expect(timing.letterPauseMs).toBe(2400);
    expect(timing.wordPauseMs).toBeNull();
  });

  it("never changes the minimum press", () => {
    const blink = defaultTimingConfig("blink");
    for (const adaptive of [null, calibrated(60, 66), calibrated(1200, 3600)]) {
      expect(effectiveTiming(config, adaptive).minimumPressMs).toBe(30);
      expect(effectiveTiming(blink, adaptive).minimumPressMs).toBe(blink.minimumPressMs);
    }
  });
});
