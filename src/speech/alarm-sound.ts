/**
 * Alarm_Sound: one 1000 ms cycle of a slow two-tone alarm, synthesised as samples.
 *
 * A 960 Hz sine for 500 ms, then a 720 Hz sine for 500 ms (240 Hz lower). Each tone fades
 * in and out linearly over 6 ms, so the tone change, the loop seam, the start and the stop
 * are all ramped and never click (Requirements 15.2, 15.4).
 *
 * The Sound_Service puts one cycle in a looping AudioBuffer, so the audio thread repeats it
 * on the context's own clock. No JavaScript timers.
 *
 * Pure: no Web Audio, no clock, no randomness.
 */

export const ALARM_HIGH_HZ = 960;
export const ALARM_LOW_HZ = 720;
export const ALARM_TONE_SECONDS = 0.5;
export const ALARM_RAMP_SECONDS = 0.006;
export const ALARM_GAIN = 1.0;
export const ALARM_STOP_SECONDS = 0.01;

/** Writes one enveloped sine tone of `length` samples into `out` from `offset`. */
function writeTone(
  out: Float32Array,
  offset: number,
  length: number,
  hz: number,
  sampleRate: number,
  rampSamples: number,
): void {
  const last = length - 1;
  for (let i = 0; i < length; i++) {
    // Linear fade: 0 at the first and last sample of the tone, 1 between the ramps.
    const envelope = rampSamples > 0 ? Math.min(1, i / rampSamples, (last - i) / rampSamples) : 1;
    // Where the fade is 0, write a plain 0: 0 × a negative sine would be -0.
    out[offset + i] = envelope === 0 ? 0 : envelope * Math.sin((2 * Math.PI * hz * i) / sampleRate);
  }
}

/**
 * One alarm cycle as samples in [-1, 1]: `round(sampleRate)` samples, the high tone in the
 * first `round(sampleRate × 0.5)` and the low tone in the rest. Each tone starts at phase 0.
 * A sample rate that is not a finite positive number gives an empty array.
 */
export function renderAlarmCycle(sampleRate: number): Float32Array {
  if (!Number.isFinite(sampleRate) || sampleRate <= 0) return new Float32Array(0);
  const total = Math.round(sampleRate * ALARM_TONE_SECONDS * 2);
  const high = Math.round(sampleRate * ALARM_TONE_SECONDS);
  const low = total - high;
  const rampSamples = Math.round(sampleRate * ALARM_RAMP_SECONDS);
  const out = new Float32Array(total);
  writeTone(out, 0, high, ALARM_HIGH_HZ, sampleRate, rampSamples);
  writeTone(out, high, low, ALARM_LOW_HZ, sampleRate, rampSamples);
  return out;
}
