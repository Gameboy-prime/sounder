import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  clampTimingConfig,
  classifyPress,
  effectiveTiming,
  resetAdaptive,
  updateAdaptive,
} from "../../engine";
import type { EffectiveTiming } from "../../engine";
import type { SwitchId } from "../../input";
import { scanGesture } from "./scan-gesture";

/** A TimingConfig in range (through the engine's own clamp) and an adaptive state, or none. */
const timingArb: fc.Arbitrary<EffectiveTiming> = fc
  .record({
    unitMs: fc.integer({ min: 60, max: 1200 }),
    dotDashThresholdUnits: fc.double({ min: 0.5, max: 19, noNaN: true }),
    longHoldThresholdUnits: fc.double({ min: 4, max: 20, noNaN: true }),
    letterPauseUnits: fc.double({ min: 2, max: 12, noNaN: true }),
    wordPauseUnits: fc.option(fc.double({ min: 6, max: 30, noNaN: true }), { nil: null }),
    minimumPressMs: fc.integer({ min: 0, max: 500 }),
    history: fc.option(fc.array(fc.integer({ min: 20, max: 4000 }), { maxLength: 30 }), {
      nil: null,
    }),
  })
  .map(({ history, ...partial }) => {
    const config = clampTimingConfig(partial);
    const adaptive =
      history === null
        ? null
        : history.reduce(
            (state, ms) => updateAdaptive(state, ms, config, true),
            resetAdaptive(config),
          );
    return effectiveTiming(config, adaptive);
  });

/** Any duration, with extra weight on and next to each boundary of the classifier. */
function durationArb(timing: EffectiveTiming): fc.Arbitrary<number> {
  const edges = [0, timing.minimumPressMs, timing.dotDashThresholdMs, timing.longHoldThresholdMs];
  return fc.oneof(
    fc.double({ min: 0, max: 30_000, noNaN: true }),
    fc
      .tuple(fc.constantFrom(...edges), fc.constantFrom(-1, -0.001, 0, 0.001, 1))
      .map(([edge, delta]) => Math.max(0, edge + delta)),
  );
}

const switchIdArb: fc.Arbitrary<SwitchId> = fc.constantFrom("primary", "dot", "dash");

describe("scanGesture", () => {
  // Feature: phrases-and-alarm, Property 10: Scan gestures agree with the classifier
  it("Property 10: agrees with classifyPress for any duration, timing, keying mode and switch", () => {
    fc.assert(
      fc.property(
        timingArb.chain((timing) => fc.tuple(fc.constant(timing), durationArb(timing))),
        fc.boolean(),
        switchIdArb,
        ([timing, duration], twoSwitch, switchId) => {
          const gesture = scanGesture(duration, timing, twoSwitch, switchId);
          const press = classifyPress(duration, timing);
          expect(gesture === "ignored").toBe(press === "ignored");
          expect(gesture === "back").toBe(press === "long-hold");
          if (press === "ignored" || press === "long-hold") return;
          if (twoSwitch && switchId === "dot") expect(gesture).toBe("next");
          else if (twoSwitch && switchId === "dash") expect(gesture).toBe("choose");
          else expect(gesture).toBe(press === "dot" ? "next" : "choose");
        },
      ),
      { numRuns: 500 },
    );
  });
});
