/**
 * Sound_Service: every sound is synthesised with Web Audio. No audio files.
 *
 * - tone mode: a 620 Hz sine while the switch is down, with a 5 ms attack and release
 *   so it never clicks.
 * - sounder mode: a short click on down, a lower clack on up.
 * - off: silent.
 * - four quiet cues: letter committed, sequence rejected, menu opened, item chosen.
 * - the Alarm_Sound: one synthesised two-tone cycle in a looping AudioBuffer, at full gain in
 *   every Sound_Mode (including off). While it sounds, sidetone, sounder clicks and cues are
 *   silent. It is timed by the audio context's own clock; this module sets no timer and
 *   reads no clock.
 *
 * Every method is a no-op when sound is off or when no AudioContext can be made. The
 * screen's visual cues never depend on this module.
 */

import {
  ALARM_GAIN,
  ALARM_RAMP_SECONDS,
  ALARM_STOP_SECONDS,
  renderAlarmCycle,
} from "./alarm-sound";
import { CUE_PATTERNS } from "./cue-patterns";
import type {
  AlarmSoundStatus,
  AudioContextLike,
  BufferSourceLike,
  CueName,
  GainLike,
  OscillatorLike,
  SoundMode,
  SoundService,
} from "./types";

export { CUE_PATTERNS } from "./cue-patterns";

export const SIDETONE_HZ = 620;
export const ENVELOPE_SECONDS = 0.005;
const SIDETONE_LEVEL = 0.16;
const CUE_LEVEL = 0.07;
const SOUNDER_LEVEL = 0.14;
/** How long the tone sample sounds, and how long after the click the sounder sample clacks. */
const SAMPLE_SECONDS = 0.15;
/** The alarm source is stopped this long after the stop ramp begins (within 50 ms, Requirement 19.1). */
export const ALARM_STOP_AFTER_SECONDS = 0.02;
/** Used when a context does not report its sample rate. */
const FALLBACK_SAMPLE_RATE = 44100;

export function createSoundService(factory: () => AudioContextLike | null): SoundService {
  let mode: SoundMode = "tone";
  let volume = 1;
  let context: AudioContextLike | null = null;
  let tried = false;
  let sidetone: { osc: OscillatorLike; gain: GainLike; level: number } | null = null;

  /** True from startAlarm until stopAlarm, whether or not the sound could be started. */
  let alarmOn = false;
  let alarmNodes: { source: BufferSourceLike; gain: GainLike } | null = null;
  let alarmStatus: AlarmSoundStatus | null = null;
  /** One rendered cycle, cached per sample rate. */
  let cycle: { rate: number; samples: Float32Array } | null = null;
  const alarmListeners = new Set<(status: AlarmSoundStatus | null) => void>();

  function getContext(): AudioContextLike | null {
    if (context) return context;
    if (tried) return null;
    tried = true;
    try {
      context = factory();
    } catch {
      context = null;
    }
    if (context?.addEventListener) {
      try {
        // An event, not a timer: the status follows the context's own state changes.
        context.addEventListener("statechange", refreshAlarmStatus);
      } catch {
        // Without the event the status still updates when resume() settles.
      }
    }
    return context;
  }

  function setAlarmStatus(next: AlarmSoundStatus | null): void {
    if (next === alarmStatus) return;
    alarmStatus = next;
    for (const listener of [...alarmListeners]) listener(next);
  }

  /** Recomputes `playing` or `blocked` from the context state. `unavailable` stays for this Alarm. */
  function refreshAlarmStatus(): void {
    if (!alarmOn || alarmStatus === "unavailable" || !alarmNodes || !context) return;
    setAlarmStatus(context.state === "running" ? "playing" : "blocked");
  }

  /** Resumes a suspended context. The returned promise settling also refreshes the alarm status. */
  function resumeIfSuspended(ctx: AudioContextLike): void {
    if (ctx.state !== "suspended") return;
    try {
      ctx.resume().then(refreshAlarmStatus, refreshAlarmStatus);
    } catch {
      // Resume can throw before a user gesture; the next press tries again.
    }
  }

  /** One short enveloped note. */
  function blip(
    hz: number,
    startOffset: number,
    duration: number,
    level: number,
    type: string,
  ): void {
    const ctx = getContext();
    if (!ctx) return;
    try {
      const start = ctx.currentTime + startOffset;
      const end = start + duration;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(hz, start);
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(level, start + ENVELOPE_SECONDS / 2);
      gain.gain.linearRampToValueAtTime(0, end);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(end + 0.01);
    } catch {
      // Audio failed; the visual cue is still shown.
    }
  }

  function cue(name: CueName): void {
    if (mode === "off" || alarmOn) return;
    for (const note of CUE_PATTERNS[name]) {
      blip(note.hz, note.at, note.duration, CUE_LEVEL * volume, "sine");
    }
  }

  function stopSidetone(): void {
    const current = sidetone;
    sidetone = null;
    const ctx = context;
    if (!current || !ctx) return;
    try {
      const now = ctx.currentTime;
      current.gain.gain.cancelScheduledValues(now);
      current.gain.gain.setValueAtTime(current.level, now);
      current.gain.gain.linearRampToValueAtTime(0, now + ENVELOPE_SECONDS);
      current.osc.stop(now + ENVELOPE_SECONDS + 0.005);
    } catch {
      // Already stopped.
    }
  }

  function cycleFor(rate: number): Float32Array {
    if (cycle && cycle.rate === rate) return cycle.samples;
    const samples = renderAlarmCycle(rate);
    cycle = { rate, samples };
    return samples;
  }

  function startAlarm(): void {
    if (alarmOn) return;
    alarmOn = true;
    stopSidetone();
    const ctx = getContext();
    if (!ctx || !ctx.createBuffer || !ctx.createBufferSource) {
      setAlarmStatus("unavailable");
      return;
    }
    let source: BufferSourceLike | null = null;
    try {
      resumeIfSuspended(ctx);
      const rate =
        ctx.sampleRate !== undefined && ctx.sampleRate > 0 ? ctx.sampleRate : FALLBACK_SAMPLE_RATE;
      const samples = cycleFor(rate);
      const buffer = ctx.createBuffer(1, samples.length, rate);
      if (buffer.copyToChannel) buffer.copyToChannel(samples, 0);
      else buffer.getChannelData(0).set(samples);
      source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const gain = ctx.createGain();
      const now = ctx.currentTime;
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(ALARM_GAIN, now + ALARM_RAMP_SECONDS);
      source.connect(gain);
      gain.connect(ctx.destination);
      source.start(now);
      alarmNodes = { source, gain };
      setAlarmStatus(ctx.state === "running" ? "playing" : "blocked");
    } catch {
      try {
        source?.stop();
      } catch {
        // Never started.
      }
      alarmNodes = null;
      setAlarmStatus("unavailable");
    }
  }

  function stopAlarm(): void {
    if (!alarmOn) return;
    alarmOn = false;
    const nodes = alarmNodes;
    alarmNodes = null;
    const ctx = context;
    if (nodes && ctx) {
      try {
        const now = ctx.currentTime;
        const param = nodes.gain.gain;
        // Hold the level reached so far, then ramp to silence: no click on stop.
        const level = param.value;
        param.cancelScheduledValues(now);
        param.setValueAtTime(level, now);
        param.linearRampToValueAtTime(0, now + ALARM_STOP_SECONDS);
        nodes.source.stop(now + ALARM_STOP_AFTER_SECONDS);
      } catch {
        // Already stopped.
      }
    }
    setAlarmStatus(null);
  }

  return {
    ensureRunning() {
      const ctx = getContext();
      if (ctx) resumeIfSuspended(ctx);
    },
    setMode(next) {
      mode = next;
      if (next !== "tone") stopSidetone();
    },
    startSidetone() {
      if (mode !== "tone" || sidetone || alarmOn) return;
      const ctx = getContext();
      if (!ctx) return;
      try {
        const now = ctx.currentTime;
        const level = SIDETONE_LEVEL * volume;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(SIDETONE_HZ, now);
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(level, now + ENVELOPE_SECONDS);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        sidetone = { osc, gain, level };
      } catch {
        sidetone = null;
      }
    },
    stopSidetone,
    playSounderDown() {
      if (mode !== "sounder" || alarmOn) return;
      blip(1800, 0, 0.018, SOUNDER_LEVEL * volume, "square");
    },
    playSounderUp() {
      if (mode !== "sounder" || alarmOn) return;
      blip(420, 0, 0.04, SOUNDER_LEVEL * volume, "square");
    },
    playLetterCommitted: () => cue("letter-committed"),
    playRejected: () => cue("rejected"),
    playMenuOpened: () => cue("menu-opened"),
    playItemChosen: () => cue("item-chosen"),
    setVolume(next) {
      volume = Math.min(1, Math.max(0, next));
    },
    playSample(sample) {
      if (alarmOn) return;
      if (sample === "tone") blip(SIDETONE_HZ, 0, SAMPLE_SECONDS, SIDETONE_LEVEL * volume, "sine");
      if (sample === "sounder") {
        blip(1800, 0, 0.018, SOUNDER_LEVEL * volume, "square");
        blip(420, SAMPLE_SECONDS, 0.04, SOUNDER_LEVEL * volume, "square");
      }
    },
    startAlarm,
    stopAlarm,
    alarmStatus: () => alarmStatus,
    subscribeAlarmStatus(listener) {
      alarmListeners.add(listener);
      return () => {
        alarmListeners.delete(listener);
      };
    },
  };
}

/** The real AudioContext, or null where it does not exist. */
export function createBrowserAudioContext(): AudioContextLike | null {
  const Ctor: typeof AudioContext | undefined =
    typeof AudioContext === "undefined"
      ? (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      : AudioContext;
  return Ctor ? (new Ctor() as unknown as AudioContextLike) : null;
}
