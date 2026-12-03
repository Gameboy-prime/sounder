import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  ALARM_HIGH_HZ,
  ALARM_LOW_HZ,
  ALARM_RAMP_SECONDS,
  ALARM_TONE_SECONDS,
  renderAlarmCycle,
} from "./alarm-sound";

/** Float32 storage rounds each sample; allow for it in the bounds. */
const EPSILON = 1e-6;

/** Zero crossings of `samples[from, to)`, skipping exact zeros. */
function zeroCrossings(samples: Float32Array, from: number, to: number): number {
  let crossings = 0;
  let previous = 0;
  for (let i = from; i < to; i++) {
    const value = samples[i] as number;
    const sign = value > 0 ? 1 : value < 0 ? -1 : 0;
    if (sign === 0) continue;
    if (previous !== 0 && sign !== previous) crossings++;
    previous = sign;
  }
  return crossings;
}

/** Cycles per second measured by counting zero crossings (two per cycle). */
function measuredHz(samples: Float32Array, from: number, to: number, sampleRate: number): number {
  return zeroCrossings(samples, from, to) / 2 / ((to - from) / sampleRate);
}

describe("renderAlarmCycle", () => {
  // Feature: phrases-and-alarm, Property 23: One alarm cycle has the declared shape
  it("has the declared length, range, zeros, ramps and two frequencies for any sample rate", () => {
    fc.assert(
      fc.property(fc.integer({ min: 8000, max: 96000 }), (rate) => {
        const samples = renderAlarmCycle(rate);
        const total = Math.round(rate * ALARM_TONE_SECONDS * 2);
        const change = Math.round(rate * ALARM_TONE_SECONDS);
        const ramp = Math.round(rate * ALARM_RAMP_SECONDS);
        expect(samples.length).toBe(Math.round(rate * 1.0));
        expect(samples.length).toBe(total);

        let outOfRange = 0;
        for (const value of samples) if (!(value >= -1 && value <= 1)) outOfRange++;
        expect(outOfRange).toBe(0);

        // First and last samples, and both sides of the 500 ms tone change, are silent.
        expect(samples[0]).toBe(0);
        expect(samples[total - 1]).toBe(0);
        expect(samples[change - 1]).toBe(0);
        expect(samples[change]).toBe(0);

        // Inside each 6 ms ramp the amplitude stays under the linear fade, and no step between
        // consecutive samples is larger than the fade's slope plus the sine's own slope.
        const tones = [
          { start: 0, length: change, hz: ALARM_HIGH_HZ },
          { start: change, length: total - change, hz: ALARM_LOW_HZ },
        ];
        const rampViolations: string[] = [];
        for (const tone of tones) {
          const last = tone.length - 1;
          const stepBound = 1 / ramp + (2 * Math.PI * tone.hz) / rate + EPSILON;
          const inRamp = (i: number) => i < ramp || i > last - ramp;
          for (let i = 0; i < tone.length; i++) {
            if (!inRamp(i)) continue;
            const value = samples[tone.start + i] as number;
            const fade = Math.min(1, i / ramp, (last - i) / ramp);
            if (Math.abs(value) > fade + EPSILON)
              rampViolations.push(`amplitude at ${tone.start + i}`);
            if (i < last && inRamp(i + 1)) {
              const next = samples[tone.start + i + 1] as number;
              if (Math.abs(next - value) > stepBound)
                rampViolations.push(`step at ${tone.start + i}`);
            }
          }
        }
        expect(rampViolations).toEqual([]);

        const high = measuredHz(samples, 0, change, rate);
        const low = measuredHz(samples, change, total, rate);
        expect(Math.abs(high - ALARM_HIGH_HZ)).toBeLessThanOrEqual(ALARM_HIGH_HZ * 0.02);
        expect(Math.abs(low - ALARM_LOW_HZ)).toBeLessThanOrEqual(ALARM_LOW_HZ * 0.02);
      }),
      { numRuns: 100 },
    );
  });

  // Shrunk counter-example of Property 23: at 8,000 Hz the last sample was -0 (a zero fade
  // times a negative sine), not 0.
  it("ends each tone on +0, not -0, at 8,000 Hz", () => {
    const samples = renderAlarmCycle(8000);
    expect(Object.is(samples[samples.length - 1], 0)).toBe(true);
    expect(Object.is(samples[3999], 0)).toBe(true);
    expect(Object.is(samples[4000], 0)).toBe(true);
    expect(Object.is(samples[0], 0)).toBe(true);
  });
});
