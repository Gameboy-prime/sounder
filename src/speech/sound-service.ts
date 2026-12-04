/**
 * Sound service: every sound is synthesised with Web Audio. No audio files.
 * Kept in one file over 300 lines: one audio context owns the sidetone, the cues and the alarm.
 *
 * - tone mode: a 620 Hz sine while the switch is down, with a 5 ms attack and release
 *   so it never clicks.
 * - sounder mode: a short click on down, a lower clack on up.
 * - off: silent.
 * - four quiet cues: letter committed, sequence rejected, menu opened, item chosen.
 * - the alarm sound: one synthesised two-tone cycle in a looping AudioBuffer, at full gain in
 *   every sound mode (including off). While it sounds, sidetone, sounder clicks and cues are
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

export const SIDETONE_HZ = 620;
export const ENVELOPE_SECONDS = 0.005;
const SIDETONE_LEVEL = 0.16;
const CUE_LEVEL = 0.07;
const SOUNDER_LEVEL = 0.14;
/** How long the tone sample sounds, and how long after the click the sounder sample clacks. */
const SAMPLE_SECONDS = 0.15;
/** The alarm source is stopped this long after the stop ramp begins, so it falls silent within 50 ms. */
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
      // No audio context (blocked or unsupported): every sound becomes a no-op and the visual
      // cues carry the feedback.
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
  function resumeIfSuspended(audio: AudioContextLike): void {
    if (audio.state !== "suspended") return;
    try {
      audio.resume().then(refreshAlarmStatus, refreshAlarmStatus);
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
    const audio = getContext();
    if (!audio) return;
    try {
      const start = audio.currentTime + startOffset;
      const end = start + duration;
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(hz, start);
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(level, start + ENVELOPE_SECONDS / 2);
      gain.gain.linearRampToValueAtTime(0, end);
      osc.connect(gain);
      gain.connect(audio.destination);
      osc.start(start);
      osc.stop(end + 0.01);
    } catch {
      // Audio failed; the visual cue is still shown, so the operator still sees the press.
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
    const audio = context;
    if (!current || !audio) return;
    try {
      const now = audio.currentTime;
      current.gain.gain.cancelScheduledValues(now);
      current.gain.gain.setValueAtTime(current.level, now);
      current.gain.gain.linearRampToValueAtTime(0, now + ENVELOPE_SECONDS);
      current.osc.stop(now + ENVELOPE_SECONDS + 0.005);
    } catch {
      // Already stopped: stopping twice is harmless and the alarm is silent either way.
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
    const audio = getContext();
    if (!audio || !audio.createBuffer || !audio.createBufferSource) {
      setAlarmStatus("unavailable");
      return;
    }
    let source: BufferSourceLike | null = null;
    try {
      resumeIfSuspended(audio);
      const rate =
        audio.sampleRate !== undefined && audio.sampleRate > 0
          ? audio.sampleRate
          : FALLBACK_SAMPLE_RATE;
      const samples = cycleFor(rate);
      const buffer = audio.createBuffer(1, samples.length, rate);
      if (buffer.copyToChannel) buffer.copyToChannel(samples, 0);
      else buffer.getChannelData(0).set(samples);
      source = audio.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const gain = audio.createGain();
      const now = audio.currentTime;
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(ALARM_GAIN, now + ALARM_RAMP_SECONDS);
      source.connect(gain);
      gain.connect(audio.destination);
      source.start(now);
      alarmNodes = { source, gain };
      setAlarmStatus(audio.state === "running" ? "playing" : "blocked");
    } catch {
      // The alarm could not start; the status becomes "unavailable" so the screen can say so.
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
    const audio = context;
    if (nodes && audio) {
      try {
        const now = audio.currentTime;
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
      const audio = getContext();
      if (audio) resumeIfSuspended(audio);
    },
    setMode(next) {
      mode = next;
      if (next !== "tone") stopSidetone();
    },
    startSidetone() {
      if (mode !== "tone" || sidetone || alarmOn) return;
      const audio = getContext();
      if (!audio) return;
      try {
        const now = audio.currentTime;
        const level = SIDETONE_LEVEL * volume;
        const osc = audio.createOscillator();
        const gain = audio.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(SIDETONE_HZ, now);
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(level, now + ENVELOPE_SECONDS);
        osc.connect(gain);
        gain.connect(audio.destination);
        osc.start(now);
        sidetone = { osc, gain, level };
      } catch {
        // Audio could not start; with no sidetone object the up event has nothing to stop.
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
