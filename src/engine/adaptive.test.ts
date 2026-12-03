import { describe, it, expect } from "vitest";
import { resetAdaptive, updateAdaptive, MAX_HISTORY } from "./adaptive.js";
import type { TimingConfig } from "./types.js";

const BASE_CONFIG: TimingConfig = {
  unitMs: 240,
  dotDashThresholdUnits: 2,
  longHoldThresholdUnits: 7,
  letterPauseUnits: 4,
  wordPauseUnits: 9,
  minimumPressMs: 30,
};

describe("resetAdaptive", () => {
  it("initialises unitEstimate from config.unitMs", () => {
    const state = resetAdaptive(BASE_CONFIG);
    expect(state.unitEstimate).toBe(240);
  });

  it("initialises threshold as dotDashThresholdUnits × unitMs", () => {
    const state = resetAdaptive(BASE_CONFIG);
    expect(state.threshold).toBe(2 * 240); // 480
  });

  it("starts with an empty history", () => {
    const state = resetAdaptive(BASE_CONFIG);
    expect(state.history).toEqual([]);
  });
});

describe("updateAdaptive — disabled", () => {
  it("returns state unchanged when enabled is false", () => {
    const state = resetAdaptive(BASE_CONFIG);
    const next = updateAdaptive(state, 100, BASE_CONFIG, false);
    expect(next).toBe(state); // exact same reference
  });
});

describe("updateAdaptive — not enough data", () => {
  it("adds to history but leaves estimates unchanged with fewer than 6 presses", () => {
    let state = resetAdaptive(BASE_CONFIG);
    for (let i = 0; i < 5; i++) {
      state = updateAdaptive(state, 80, BASE_CONFIG, true);
    }
    expect(state.history).toHaveLength(5);
    expect(state.unitEstimate).toBe(240); // unchanged
    expect(state.threshold).toBe(480); // unchanged
  });

  it("leaves estimates unchanged when all presses are unimodal (no clear gap)", () => {
    let state = resetAdaptive(BASE_CONFIG);
    // All presses similar in duration — no clear ratio gap
    for (let i = 0; i < 12; i++) {
      state = updateAdaptive(state, 100 + (i % 3) * 5, BASE_CONFIG, true);
    }
    // With a ratio gap < 1.5 the estimates should not update
    expect(state.unitEstimate).toBe(240);
  });
});

describe("updateAdaptive — convergence with well-separated clusters", () => {
  it("unitEstimate converges toward dot median after 12 clear presses", () => {
    let state = resetAdaptive(BASE_CONFIG);
    // Dots ~80 ms, dashes ~320 ms (ratio = 4, well above 1.8)
    const dotDurations = [75, 80, 82, 78, 81, 77]; // 6 dots
    const dashDurations = [310, 320, 330, 315, 325, 318]; // 6 dashes
    // Interleave them
    for (let i = 0; i < 6; i++) {
      state = updateAdaptive(state, dotDurations[i], BASE_CONFIG, true);
      state = updateAdaptive(state, dashDurations[i], BASE_CONFIG, true);
    }
    // After 12 presses with clear separation, unit estimate should be near 80
    // (dot median), but constrained by the 25% step limit from 240 start
    // After several steps it should converge downward from 240
    expect(state.unitEstimate).toBeLessThan(240);
  });

  it("threshold lies between dot median and dash median after convergence", () => {
    let state = resetAdaptive(BASE_CONFIG);
    const dotDurations = [75, 80, 82, 78, 81, 77, 79, 83, 76, 80];
    const dashDurations = [310, 320, 330, 315, 325, 318, 312, 322, 328, 317];
    for (let i = 0; i < 10; i++) {
      state = updateAdaptive(state, dotDurations[i], BASE_CONFIG, true);
      state = updateAdaptive(state, dashDurations[i], BASE_CONFIG, true);
    }
    const dotMedian = 80; // approximate
    const dashMedian = 320; // approximate
    expect(state.threshold).toBeGreaterThan(dotMedian);
    expect(state.threshold).toBeLessThan(dashMedian);
  });

  it("threshold is geometric mean of dot and dash medians after convergence", () => {
    let state = resetAdaptive(BASE_CONFIG);
    const dots = [75, 80, 82, 78, 81, 77];
    const dashes = [310, 320, 330, 315, 325, 318];
    for (let i = 0; i < 6; i++) {
      state = updateAdaptive(state, dots[i], BASE_CONFIG, true);
      state = updateAdaptive(state, dashes[i], BASE_CONFIG, true);
    }
    // threshold = geometric mean of dot median (~80) and dash median (~320)
    // = sqrt(80 × 320) = sqrt(25600) = 160
    const dotMed = 80,
      dashMed = 320;
    const expectedThreshold = Math.sqrt(dotMed * dashMed); // ~160
    expect(state.threshold).toBeGreaterThan(state.unitEstimate);
    expect(state.threshold).toBeLessThan(dashMed);
    // sanity: threshold is in the right ballpark
    expect(state.threshold).toBeGreaterThan(expectedThreshold * 0.9);
    expect(state.threshold).toBeLessThan(expectedThreshold * 1.1);
  });
});

describe("updateAdaptive — convergence speed", () => {
  it("unitEstimate converges in one step (no step limit) when data is clean", () => {
    // Without a step limit, the estimate should jump directly to the dot
    // median on first clustering, not creep toward it over many updates.
    const state = resetAdaptive(BASE_CONFIG); // unitEstimate = 240

    const presses: number[] = [];
    for (let i = 0; i < 6; i++) presses.push(80); // 6 dots
    for (let i = 0; i < 6; i++) presses.push(320); // 6 dashes

    let next = state;
    for (const d of presses) {
      next = updateAdaptive(next, d, BASE_CONFIG, true);
    }
    // Should converge to ~80 in a single clustering step, not over many steps
    expect(next.unitEstimate).toBeCloseTo(80, 0);
  });
});

describe("updateAdaptive — history trimming", () => {
  it("history never exceeds MAX_HISTORY entries", () => {
    let state = resetAdaptive(BASE_CONFIG);
    for (let i = 0; i < MAX_HISTORY + 10; i++) {
      state = updateAdaptive(state, 100, BASE_CONFIG, true);
    }
    expect(state.history.length).toBeLessThanOrEqual(MAX_HISTORY);
  });
});

// ---------------------------------------------------------------------------
// Regressions from property-test counter-examples
// ---------------------------------------------------------------------------

describe("regression: convergence from a far starting unit", () => {
  it("starting at 561 ms, a 60 ms operator is learned within 12 presses", () => {
    // Under the old 25 percent step limit this needed 13 presses: after 12 the
    // threshold was 112.33 ms, just above the shortest dash (112.2 ms).
    const config: TimingConfig = { ...BASE_CONFIG, unitMs: 561 };
    const jitter = (seed: number, i: number) =>
      1 + (((seed * (i + 1) * 7 + 13) % 31) / 31 - 0.5) * 0.3;
    let state = resetAdaptive(config);
    for (let i = 0; i < 6; i++) {
      state = updateAdaptive(state, 60 * jitter(1, i), config, true);
      state = updateAdaptive(state, 132 * jitter(2, i), config, true);
    }
    expect(state.calibrated).toBe(true);
    expect(state.threshold).toBeGreaterThan(69);
    expect(state.threshold).toBeLessThan(112.2);
  });
});

describe("regression: worst-case median ratio", () => {
  it("accepts dots 15 percent long and dashes 15 percent short at D = 2.2 d", () => {
    // Median ratio is 112.2 / 69 = 1.626. The first ratio guard (1.8) rejected
    // this split, so the operator was never learned.
    const config: TimingConfig = { ...BASE_CONFIG, unitMs: 60 };
    let state = resetAdaptive(config);
    for (let i = 0; i < 7; i++) state = updateAdaptive(state, 69, config, true);
    for (let i = 0; i < 5; i++) state = updateAdaptive(state, 112.2, config, true);
    expect(state.calibrated).toBe(true);
    expect(state.threshold).toBeGreaterThan(69);
    expect(state.threshold).toBeLessThan(112.2);
  });
});
