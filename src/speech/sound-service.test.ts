import { describe, expect, it } from "vitest";
import { CUE_PATTERNS, createSoundService, ENVELOPE_SECONDS, SIDETONE_HZ } from "./sound-service";
import type { AudioContextLike, AudioParamLike } from "./types";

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
  const ctx: AudioContextLike = {
    state,
    currentTime: 1,
    destination: {},
    async resume() {
      resumed++;
    },
    createOscillator() {
      const record = { type: "", hz: [] as number[], started: [] as number[], stopped: [] as number[], gainSets: [] as Ramp[], gainRamps: [] as Ramp[] };
      oscillators.push(record);
      const param: AudioParamLike = {
        value: 0,
        setValueAtTime(v) {
          record.hz.push(v);
        },
        linearRampToValueAtTime() {},
        cancelScheduledValues() {},
      };
      return {
        set type(v: string) {
          record.type = v;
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
  return { ctx, oscillators, resumed: () => resumed };
}

describe("createSoundService", () => {
  it("creates the context lazily and resumes it when suspended", () => {
    let made = 0;
    const f = fakeContext("suspended");
    const sound = createSoundService(() => {
      made++;
      return f.ctx;
    });
    expect(made).toBe(0);
    sound.ensureRunning();
    sound.ensureRunning();
    expect(made).toBe(1);
    expect(f.resumed()).toBe(2);
  });

  it("plays a 620 Hz sine with a 5 ms attack and release", () => {
    const f = fakeContext("running");
    const sound = createSoundService(() => f.ctx);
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
    const sound = createSoundService(() => f.ctx);
    sound.setMode("sounder");
    sound.startSidetone();
    expect(f.oscillators).toHaveLength(0);
    sound.playSounderDown();
    sound.playSounderUp();
    expect(f.oscillators[0]?.hz[0]).toBeGreaterThan(f.oscillators[1]?.hz[0] ?? Infinity);
  });

  it("off mode is silent", () => {
    const f = fakeContext("running");
    const sound = createSoundService(() => f.ctx);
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
    const sound = createSoundService(() => f.ctx);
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
