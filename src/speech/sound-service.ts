/**
 * Sound_Service: every sound is synthesised with Web Audio. No audio files.
 *
 * - tone mode: a 620 Hz sine while the switch is down, with a 5 ms attack and release
 *   so it never clicks.
 * - sounder mode: a short click on down, a lower clack on up.
 * - off: silent.
 * - four quiet cues: letter committed, sequence rejected, menu opened, item chosen.
 *
 * Every method is a no-op when sound is off or when no AudioContext can be made. The
 * screen's visual cues never depend on this module.
 */

import type { AudioContextLike, CueName, GainLike, OscillatorLike, SoundMode, SoundService } from "./types";

export const SIDETONE_HZ = 620;
export const ENVELOPE_SECONDS = 0.005;
const SIDETONE_LEVEL = 0.16;
const CUE_LEVEL = 0.07;

interface Note {
  readonly hz: number;
  /** Seconds after the cue starts. */
  readonly at: number;
  readonly duration: number;
}

/** Distinct pitch patterns, so the cues can be told apart by ear. */
export const CUE_PATTERNS: Readonly<Record<CueName, readonly Note[]>> = {
  "letter-committed": [{ hz: 880, at: 0, duration: 0.07 }],
  rejected: [
    { hz: 220, at: 0, duration: 0.08 },
    { hz: 165, at: 0.1, duration: 0.12 },
  ],
  "menu-opened": [
    { hz: 523, at: 0, duration: 0.07 },
    { hz: 784, at: 0.09, duration: 0.09 },
  ],
  "item-chosen": [
    { hz: 659, at: 0, duration: 0.06 },
    { hz: 659, at: 0.09, duration: 0.06 },
    { hz: 988, at: 0.18, duration: 0.08 },
  ],
};

export function createSoundService(factory: () => AudioContextLike | null): SoundService {
  let mode: SoundMode = "tone";
  let context: AudioContextLike | null = null;
  let tried = false;
  let sidetone: { osc: OscillatorLike; gain: GainLike } | null = null;

  function getContext(): AudioContextLike | null {
    if (context) return context;
    if (tried) return null;
    tried = true;
    try {
      context = factory();
    } catch {
      context = null;
    }
    return context;
  }

  /** One short enveloped note. */
  function blip(hz: number, startOffset: number, duration: number, level: number, type: string): void {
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
    if (mode === "off") return;
    for (const note of CUE_PATTERNS[name]) blip(note.hz, note.at, note.duration, CUE_LEVEL, "sine");
  }

  function stopSidetone(): void {
    const current = sidetone;
    sidetone = null;
    const ctx = context;
    if (!current || !ctx) return;
    try {
      const now = ctx.currentTime;
      current.gain.gain.cancelScheduledValues(now);
      current.gain.gain.setValueAtTime(SIDETONE_LEVEL, now);
      current.gain.gain.linearRampToValueAtTime(0, now + ENVELOPE_SECONDS);
      current.osc.stop(now + ENVELOPE_SECONDS + 0.005);
    } catch {
      // Already stopped.
    }
  }

  return {
    ensureRunning() {
      const ctx = getContext();
      if (ctx && ctx.state === "suspended") {
        try {
          ctx.resume().catch(() => undefined);
        } catch {
          // Resume can throw before a user gesture; the next press tries again.
        }
      }
    },
    setMode(next) {
      mode = next;
      if (next !== "tone") stopSidetone();
    },
    startSidetone() {
      if (mode !== "tone" || sidetone) return;
      const ctx = getContext();
      if (!ctx) return;
      try {
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(SIDETONE_HZ, now);
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(SIDETONE_LEVEL, now + ENVELOPE_SECONDS);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        sidetone = { osc, gain };
      } catch {
        sidetone = null;
      }
    },
    stopSidetone,
    playSounderDown() {
      if (mode !== "sounder") return;
      blip(1800, 0, 0.018, 0.14, "square");
    },
    playSounderUp() {
      if (mode !== "sounder") return;
      blip(420, 0, 0.04, 0.14, "square");
    },
    playLetterCommitted: () => cue("letter-committed"),
    playRejected: () => cue("rejected"),
    playMenuOpened: () => cue("menu-opened"),
    playItemChosen: () => cue("item-chosen"),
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
