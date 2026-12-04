import { describe, expect, it } from "vitest";
import {
  ALARM_GAIN,
  ALARM_HIGH_HZ,
  ALARM_LOW_HZ,
  ALARM_RAMP_SECONDS,
  ALARM_STOP_SECONDS,
  ALARM_TONE_SECONDS,
  renderAlarmCycle,
} from "./alarm-sound";
import { CUE_PATTERNS } from "./cue-patterns";
import {
  ALARM_STOP_AFTER_SECONDS,
  createSoundService,
  ENVELOPE_SECONDS,
  SIDETONE_HZ,
} from "./sound-service";
import type { AudioBufferLike, AudioContextLike, AudioParamLike } from "./types";

interface Ramp {
  value: number;
  time: number;
}
function fakeContext(state = "suspended") {
  const oscillators: {
    type: string;
    hz: number[];
    started: number[];
    stopped: number[];
    gainSets: Ramp[];
    gainRamps: Ramp[];
  }[] = [];
  let resumed = 0;
  const audio: AudioContextLike = {
    state,
    currentTime: 1,
    destination: {},
    async resume() {
      resumed++;
    },
    createOscillator() {
      const record = {
        type: "",
        hz: [] as number[],
        started: [] as number[],
        stopped: [] as number[],
        gainSets: [] as Ramp[],
        gainRamps: [] as Ramp[],
      };
      oscillators.push(record);
      const param: AudioParamLike = {
        value: 0,
        setValueAtTime(hz) {
          record.hz.push(hz);
        },
        linearRampToValueAtTime() {},
        cancelScheduledValues() {},
      };
      return {
        set type(type: string) {
          record.type = type;
        },
        get type() {
          return record.type;
        },
        frequency: param,
        connect() {},
        disconnect() {},
        start: (t) => record.started.push(t ?? 0),
        stop: (t) => record.stopped.push(t ?? 0),
      };
    },
    createGain() {
      const record = oscillators[oscillators.length - 1];
      return {
        gain: {
          value: 0,
          setValueAtTime: (value, time) => record?.gainSets.push({ value, time }),
          linearRampToValueAtTime: (value, time) => record?.gainRamps.push({ value, time }),
          cancelScheduledValues() {},
        },
        connect() {},
        disconnect() {},
      };
    },
  };
  return { audio, oscillators, resumed: () => resumed };
}

describe("createSoundService", () => {
  it("plays the sidetone and cues at the chosen volume", () => {
    const f = fakeContext("running");
    const sound = createSoundService(() => f.audio);
    sound.startSidetone();
    sound.stopSidetone();
    sound.setVolume(0.5);
    sound.startSidetone();
    const full = f.oscillators[0]?.gainRamps[0]?.value ?? 0;
    const half = f.oscillators[1]?.gainRamps[0]?.value ?? 0;
    expect(half).toBeCloseTo(full / 2);
  });

  it("plays a sample of a sound mode even while another mode is set", () => {
    const f = fakeContext("running");
    const sound = createSoundService(() => f.audio);
    sound.setMode("off");
    sound.playSample("sounder");
    expect(f.oscillators).toHaveLength(2);
    sound.playSample("off");
    expect(f.oscillators).toHaveLength(2);
    sound.playSample("tone");
    expect(f.oscillators[2]?.hz).toEqual([SIDETONE_HZ]);
  });
  it("creates the context lazily and resumes it when suspended", () => {
    let made = 0;
    const f = fakeContext("suspended");
    const sound = createSoundService(() => {
      made++;
      return f.audio;
    });
    expect(made).toBe(0);
    sound.ensureRunning();
    sound.ensureRunning();
    expect(made).toBe(1);
    expect(f.resumed()).toBe(2);
  });

  it("plays a 620 Hz sine with a 5 ms attack and release", () => {
    const f = fakeContext("running");
    const sound = createSoundService(() => f.audio);
    sound.startSidetone();
    const osc = f.oscillators[0];
    expect(osc?.type).toBe("sine");
    expect(osc?.hz).toEqual([SIDETONE_HZ]);
    expect(osc?.gainSets[0]).toEqual({ value: 0, time: 1 });
    expect(osc?.gainRamps[0]?.time).toBeCloseTo(1 + ENVELOPE_SECONDS);
    sound.stopSidetone();
    const release = osc?.gainRamps[1];
    expect(release?.value).toBe(0);
    expect(release?.time).toBeCloseTo(1 + ENVELOPE_SECONDS);
    expect(osc?.stopped[0]).toBeGreaterThan(1 + ENVELOPE_SECONDS);
  });

  it("sounder mode clicks on down and clacks lower on up, with no sidetone", () => {
    const f = fakeContext("running");
    const sound = createSoundService(() => f.audio);
    sound.setMode("sounder");
    sound.startSidetone();
    expect(f.oscillators).toHaveLength(0);
    sound.playSounderDown();
    sound.playSounderUp();
    expect(f.oscillators[0]?.hz[0]).toBeGreaterThan(f.oscillators[1]?.hz[0] ?? Infinity);
  });

  it("off mode is silent", () => {
    const f = fakeContext("running");
    const sound = createSoundService(() => f.audio);
    sound.setMode("off");
    sound.startSidetone();
    sound.playSounderDown();
    sound.playLetterCommitted();
    sound.playRejected();
    sound.playMenuOpened();
    sound.playItemChosen();
    expect(f.oscillators).toHaveLength(0);
  });

  it("gives the four cues four different pitch patterns", () => {
    const patterns = Object.values(CUE_PATTERNS).map((notes) => notes.map((n) => n.hz).join(","));
    expect(new Set(patterns).size).toBe(4);
  });

  it("plays each cue", () => {
    const f = fakeContext("running");
    const sound = createSoundService(() => f.audio);
    sound.playLetterCommitted();
    sound.playRejected();
    sound.playMenuOpened();
    sound.playItemChosen();
    expect(f.oscillators).toHaveLength(1 + 2 + 2 + 3);
  });

  it("does nothing, and does not throw, when there is no AudioContext", () => {
    const sound = createSoundService(() => null);
    expect(() => {
      sound.ensureRunning();
      sound.startSidetone();
      sound.stopSidetone();
      sound.playSounderDown();
      sound.playItemChosen();
    }).not.toThrow();
    const throwing = createSoundService(() => {
      throw new Error("blocked");
    });
    expect(() => throwing.ensureRunning()).not.toThrow();
  });
});

// ── alarm sound ─────────────────────────────────────────────────────────────

interface GainRecord {
  sets: Ramp[];
  ramps: Ramp[];
  cancels: number[];
}

interface SourceRecord {
  buffer: { length: number; rate: number; data: Float32Array } | null;
  loop: boolean;
  started: number[];
  stopped: number[];
  connected: boolean;
}

/** A context with buffer support, a settable state and a statechange trigger. */
function alarmContext(options?: {
  state?: string;
  sampleRate?: number;
  buffers?: boolean;
  throwOnSource?: boolean;
}) {
  const gains: GainRecord[] = [];
  const sources: SourceRecord[] = [];
  const oscillators: { stopped: number[] }[] = [];
  const stateListeners: (() => void)[] = [];
  let state = options?.state ?? "running";
  let resumes = 0;
  let resolveResume: (() => void) | null = null;
  const sampleRate = options?.sampleRate ?? 8000;
  const audio: AudioContextLike & { currentTime: number } = {
    get state() {
      return state;
    },
    currentTime: 2,
    destination: {},
    sampleRate,
    resume() {
      resumes++;
      return new Promise<void>((resolve) => {
        resolveResume = resolve;
      });
    },
    addEventListener(type, listener) {
      if (type === "statechange") stateListeners.push(listener);
    },
    createOscillator() {
      const record = { stopped: [] as number[] };
      oscillators.push(record);
      const param: AudioParamLike = {
        value: 0,
        setValueAtTime() {},
        linearRampToValueAtTime() {},
        cancelScheduledValues() {},
      };
      return {
        type: "",
        frequency: param,
        connect() {},
        disconnect() {},
        start() {},
        stop: (t) => void record.stopped.push(t ?? 0),
      };
    },
    createGain() {
      const record: GainRecord = { sets: [], ramps: [], cancels: [] };
      gains.push(record);
      const gain: AudioParamLike = {
        value: 0,
        setValueAtTime(value, time) {
          record.sets.push({ value, time });
          gain.value = value;
        },
        linearRampToValueAtTime(value, time) {
          record.ramps.push({ value, time });
          gain.value = value;
        },
        cancelScheduledValues(time) {
          record.cancels.push(time);
        },
      };
      return { gain, connect() {}, disconnect() {} };
    },
  };
  if (options?.buffers !== false) {
    audio.createBuffer = (channels, length, rate) => {
      expect(channels).toBe(1);
      const data = new Float32Array(length);
      return { getChannelData: () => data, rate, length, data } as never;
    };
    audio.createBufferSource = () => {
      if (options?.throwOnSource) throw new Error("no source");
      const record: SourceRecord = {
        buffer: null,
        loop: false,
        started: [],
        stopped: [],
        connected: false,
      };
      sources.push(record);
      return {
        get buffer(): AudioBufferLike | null {
          return null;
        },
        set buffer(b: AudioBufferLike | null) {
          record.buffer = b as unknown as SourceRecord["buffer"];
        },
        get loop() {
          return record.loop;
        },
        set loop(looping: boolean) {
          record.loop = looping;
        },
        connect() {
          record.connected = true;
        },
        start: (t) => void record.started.push(t ?? 0),
        stop: (t) => void record.stopped.push(t ?? 0),
      };
    };
  }
  return {
    audio,
    gains,
    sources,
    oscillators,
    resumes: () => resumes,
    setState(next: string) {
      state = next;
      for (const listener of stateListeners) listener();
    },
    async settleResume() {
      resolveResume?.();
      await Promise.resolve();
      await Promise.resolve();
    },
  };
}

/** The gain node created for the alarm (the one after the buffer source). */
function alarmGain(f: ReturnType<typeof alarmContext>): GainRecord {
  const gain = f.gains[f.gains.length - 1];
  if (!gain) throw new Error("no gain");
  return gain;
}

describe("sound service alarm", () => {
  it("plays one rendered cycle in a looping buffer source, started now", () => {
    const f = alarmContext({ sampleRate: 8000 });
    const sound = createSoundService(() => f.audio);
    sound.startAlarm();
    expect(f.sources).toHaveLength(1);
    const source = f.sources[0];
    expect(source?.loop).toBe(true);
    expect(source?.connected).toBe(true);
    expect(source?.started).toEqual([2]);
    expect(source?.stopped).toEqual([]);
    // One 1000 ms cycle: 500 ms of 960 Hz then 500 ms of 720 Hz.
    expect(source?.buffer?.length).toBe(8000);
    expect(source?.buffer?.rate).toBe(8000);
    expect(Array.from(source?.buffer?.data ?? [])).toEqual(Array.from(renderAlarmCycle(8000)));
    expect(ALARM_HIGH_HZ).toBeGreaterThanOrEqual(800);
    expect(ALARM_HIGH_HZ).toBeLessThanOrEqual(1000);
    expect(ALARM_HIGH_HZ - ALARM_LOW_HZ).toBeGreaterThanOrEqual(200);
    expect(ALARM_TONE_SECONDS).toBe(0.5);
  });

  it("ramps the gain from 0 to 1.0 over 6 ms", () => {
    const f = alarmContext();
    const sound = createSoundService(() => f.audio);
    sound.startAlarm();
    const gain = alarmGain(f);
    expect(gain.sets).toEqual([{ value: 0, time: 2 }]);
    expect(gain.ramps).toHaveLength(1);
    expect(gain.ramps[0]?.value).toBe(1.0);
    expect(gain.ramps[0]?.time).toBeCloseTo(2 + 0.006);
    expect(ALARM_RAMP_SECONDS).toBeGreaterThanOrEqual(0.005);
  });

  it("keeps the alarm at full gain whatever the volume", () => {
    const f = alarmContext();
    const sound = createSoundService(() => f.audio);
    sound.setVolume(0);
    sound.startAlarm();
    expect(alarmGain(f).ramps[0]?.value).toBe(ALARM_GAIN);
  });

  it.each(["tone", "sounder", "off"] as const)("plays at gain 1.0 in %s mode", (mode) => {
    const f = alarmContext();
    const sound = createSoundService(() => f.audio);
    sound.setMode(mode);
    sound.startAlarm();
    expect(f.sources).toHaveLength(1);
    expect(alarmGain(f).ramps[0]?.value).toBe(ALARM_GAIN);
    expect(ALARM_GAIN).toBe(1.0);
  });

  it("ramps to 0 over 10 ms and stops the source by 20 ms after stopAlarm", () => {
    const f = alarmContext();
    const sound = createSoundService(() => f.audio);
    sound.startAlarm();
    f.audio.currentTime = 5;
    sound.stopAlarm();
    const gain = alarmGain(f);
    expect(gain.cancels).toEqual([5]);
    expect(gain.sets[gain.sets.length - 1]).toEqual({ value: 1.0, time: 5 });
    const release = gain.ramps[gain.ramps.length - 1];
    expect(release?.value).toBe(0);
    expect(release?.time).toBeCloseTo(5 + ALARM_STOP_SECONDS);
    expect(ALARM_STOP_SECONDS).toBeGreaterThanOrEqual(0.005);
    const stopAt = f.sources[0]?.stopped[0] ?? Infinity;
    expect(stopAt).toBeGreaterThan(release?.time ?? Infinity);
    expect(stopAt).toBeLessThanOrEqual(5 + 0.02 + 1e-9);
    expect(ALARM_STOP_AFTER_SECONDS).toBeLessThanOrEqual(0.05);
  });

  it("stops a playing sidetone when the alarm starts", () => {
    const f = alarmContext();
    const sound = createSoundService(() => f.audio);
    sound.startSidetone();
    expect(f.oscillators).toHaveLength(1);
    sound.startAlarm();
    expect(f.oscillators[0]?.stopped).toHaveLength(1);
  });

  it("plays no sidetone, sounder click or cue while the alarm sounds, and plays them again after", () => {
    const f = alarmContext();
    const sound = createSoundService(() => f.audio);
    sound.startAlarm();
    sound.startSidetone();
    sound.playLetterCommitted();
    sound.playRejected();
    sound.playMenuOpened();
    sound.playItemChosen();
    sound.setMode("sounder");
    sound.playSounderDown();
    sound.playSounderUp();
    expect(f.oscillators).toHaveLength(0);
    sound.stopAlarm();
    sound.playSounderDown();
    sound.setMode("tone");
    sound.startSidetone();
    expect(f.oscillators).toHaveLength(2);
  });

  it("does nothing on a second startAlarm while the alarm sounds", () => {
    const f = alarmContext();
    const sound = createSoundService(() => f.audio);
    const seen: (string | null)[] = [];
    sound.subscribeAlarmStatus((s) => seen.push(s));
    sound.startAlarm();
    sound.startAlarm();
    expect(f.sources).toHaveLength(1);
    expect(seen).toEqual(["playing"]);
  });

  it("reports null while no alarm sounds, and null again after stop", () => {
    const f = alarmContext();
    const sound = createSoundService(() => f.audio);
    expect(sound.alarmStatus()).toBeNull();
    sound.startAlarm();
    expect(sound.alarmStatus()).toBe("playing");
    sound.stopAlarm();
    expect(sound.alarmStatus()).toBeNull();
    // A stop with no alarm does nothing.
    sound.stopAlarm();
    expect(f.sources[0]?.stopped).toHaveLength(1);
  });

  it("reports unavailable with no context", () => {
    const sound = createSoundService(() => null);
    const seen: (string | null)[] = [];
    sound.subscribeAlarmStatus((s) => seen.push(s));
    expect(() => sound.startAlarm()).not.toThrow();
    expect(sound.alarmStatus()).toBe("unavailable");
    sound.stopAlarm();
    expect(seen).toEqual(["unavailable", null]);
  });

  it("reports unavailable when the context factory throws", () => {
    const sound = createSoundService(() => {
      throw new Error("blocked");
    });
    sound.startAlarm();
    expect(sound.alarmStatus()).toBe("unavailable");
  });

  it("reports unavailable with no buffer support", () => {
    const f = alarmContext({ buffers: false });
    const sound = createSoundService(() => f.audio);
    sound.startAlarm();
    expect(sound.alarmStatus()).toBe("unavailable");
    expect(f.gains).toHaveLength(0);
  });

  it("reports unavailable when a Web Audio call throws, and stays unavailable on statechange", () => {
    const f = alarmContext({ throwOnSource: true });
    const sound = createSoundService(() => f.audio);
    expect(() => sound.startAlarm()).not.toThrow();
    expect(sound.alarmStatus()).toBe("unavailable");
    f.setState("running");
    expect(sound.alarmStatus()).toBe("unavailable");
    expect(() => sound.stopAlarm()).not.toThrow();
    expect(sound.alarmStatus()).toBeNull();
  });

  it("is blocked while suspended, tries to resume, and plays after statechange to running", () => {
    const f = alarmContext({ state: "suspended" });
    const sound = createSoundService(() => f.audio);
    const seen: (string | null)[] = [];
    sound.subscribeAlarmStatus((s) => seen.push(s));
    sound.startAlarm();
    expect(f.resumes()).toBe(1);
    expect(sound.alarmStatus()).toBe("blocked");
    f.setState("interrupted");
    expect(sound.alarmStatus()).toBe("blocked");
    f.setState("running");
    expect(sound.alarmStatus()).toBe("playing");
    f.setState("suspended");
    expect(sound.alarmStatus()).toBe("blocked");
    expect(seen).toEqual(["blocked", "playing", "blocked"]);
  });

  it("recomputes the status when resume() settles", async () => {
    const f = alarmContext({ state: "suspended" });
    const sound = createSoundService(() => f.audio);
    sound.startAlarm();
    expect(sound.alarmStatus()).toBe("blocked");
    // The state changes without an event (some browsers); the settled resume picks it up.
    Object.defineProperty(f.audio, "state", { get: () => "running" });
    await f.settleResume();
    expect(sound.alarmStatus()).toBe("playing");
  });

  it("stops notifying after unsubscribe", () => {
    const f = alarmContext();
    const sound = createSoundService(() => f.audio);
    const seen: (string | null)[] = [];
    const off = sound.subscribeAlarmStatus((s) => seen.push(s));
    off();
    sound.startAlarm();
    expect(seen).toEqual([]);
  });
});
