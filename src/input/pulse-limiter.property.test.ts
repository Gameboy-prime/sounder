import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { createHaptics } from "./haptics";
import { MAX_PULSES_PER_WINDOW, PULSE_WINDOW_MS, allowPulse, recentPulses } from "./pulse-limiter";

/** Non-decreasing timestamps built from arbitrary gaps. */
const timestamps = fc.array(fc.integer({ min: 0, max: 700 }), { maxLength: 80 }).map((gaps) => {
  let time = 0;
  return gaps.map((gap) => (time += gap));
});

describe("Pulse_Limiter", () => {
  // Feature: settings-and-learn, Property 10: Pulse limiter never exceeds three per second
  it("Property 10: no 1000 ms window ever holds more than three pulses", () => {
    fc.assert(
      fc.property(timestamps, (requests) => {
        let started: number[] = [];
        const allowed: number[] = [];
        for (const now of requests) {
          if (!allowPulse(started, now)) continue;
          started = [...recentPulses(started, now), now];
          allowed.push(now);
        }
        for (const start of allowed) {
          const inWindow = allowed.filter((t) => t >= start && t < start + PULSE_WINDOW_MS);
          expect(inWindow.length).toBeLessThanOrEqual(MAX_PULSES_PER_WINDOW);
        }
      }),
      { numRuns: 300 },
    );
  });

  // Feature: settings-and-learn, Property 11: No haptic pulse while suppressed
  it("Property 11: with vibration off or the alarm showing, nothing reaches the Vibration API", () => {
    const request = fc.record({
      kind: fc.constantFrom("press" as const, "letter" as const),
      gap: fc.integer({ min: 0, max: 2000 }),
    });
    fc.assert(
      fc.property(
        fc.array(request, { maxLength: 60 }),
        fc.constantFrom("vibration-off" as const, "alarm" as const),
        (requests, suppression) => {
          const calls: number[] = [];
          const haptics = createHaptics({ vibrate: (ms) => calls.push(ms) });
          if (suppression === "vibration-off") haptics.setEnabled(false);
          else haptics.setAlarmActive(true);
          let now = 0;
          for (const { kind, gap } of requests) {
            now += gap;
            if (kind === "press") haptics.pressPulse(now);
            else haptics.letterPulse(now);
          }
          expect(calls).toEqual([]);
        },
      ),
      { numRuns: 300 },
    );
  });
});
