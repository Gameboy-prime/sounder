import { describe, expect, it } from "vitest";
import { createFakeSpeaker, createSpeaker } from "./speaker";
import type { SpeechSynthesisLike } from "./types";

function voice(uri: string): SpeechSynthesisVoice {
  return { voiceURI: uri, name: uri, lang: "en-GB", default: false, localService: true };
}

function fakeSynth(initialVoices: SpeechSynthesisVoice[] = [voice("a")]) {
  const calls: string[] = [];
  const utterances: {
    text: string;
    voice?: SpeechSynthesisVoice;
    rate?: number;
    pitch?: number;
  }[] = [];
  let listener: (() => void) | null = null;
  let voices = initialVoices;
  const synth: SpeechSynthesisLike = {
    speak(u) {
      calls.push("speak");
      utterances.push(u as unknown as { text: string });
    },
    cancel() {
      calls.push("cancel");
    },
    getVoices: () => voices,
    addEventListener: (_type, l) => {
      listener = l;
    },
    removeEventListener: () => {
      listener = null;
    },
  };
  return {
    synth,
    calls,
    utterances,
    setVoices(next: SpeechSynthesisVoice[]) {
      voices = next;
      listener?.();
    },
  };
}

const makeUtterance = (text: string) => ({ text }) as unknown as SpeechSynthesisUtterance;

describe("createSpeaker", () => {
  it("cancels before every speak", () => {
    const f = fakeSynth();
    const speaker = createSpeaker(f.synth, makeUtterance);
    speaker.speak("Hi");
    speaker.speak("Again");
    expect(f.calls).toEqual(["cancel", "speak", "cancel", "speak"]);
  });

  it("splits long text into utterances of 160 characters or fewer, in order", () => {
    const f = fakeSynth();
    const speaker = createSpeaker(f.synth, makeUtterance);
    const text = Array.from({ length: 80 }, (_, i) => `word${i}`).join(" ");
    speaker.speak(text);
    expect(f.utterances.length).toBeGreaterThan(1);
    expect(f.utterances.every((u) => u.text.length <= 160)).toBe(true);
    expect(f.utterances.map((u) => u.text).join(" ")).toBe(text);
  });

  it("picks up voices that load late", () => {
    const f = fakeSynth([]);
    const speaker = createSpeaker(f.synth, makeUtterance);
    let heard = 0;
    speaker.subscribeVoices(() => heard++);
    expect(speaker.isAvailable()).toBe(false);
    f.setVoices([voice("late")]);
    expect(speaker.voices.map((voice) => voice.voiceURI)).toEqual(["late"]);
    expect(speaker.isAvailable()).toBe(true);
    expect(heard).toBe(1);
  });

  it("uses the stored voice when present", () => {
    const f = fakeSynth([voice("a"), voice("b")]);
    const speaker = createSpeaker(f.synth, makeUtterance);
    speaker.setVoiceURI("b");
    speaker.speak("Hi");
    expect(f.utterances[0]?.voice?.voiceURI).toBe("b");
  });

  it("speaks at the chosen rate and pitch", () => {
    const f = fakeSynth([voice("a")]);
    const speaker = createSpeaker(f.synth, makeUtterance);
    speaker.setVoiceOptions({ rate: 1.4, pitch: 0.8 });
    speaker.speak("Hi");
    expect(f.utterances[0]?.rate).toBe(1.4);
    expect(f.utterances[0]?.pitch).toBe(0.8);
  });

  it("is unavailable and silent without speechSynthesis", () => {
    const speaker = createSpeaker(null);
    expect(speaker.isAvailable()).toBe(false);
    expect(() => speaker.speak("Hi")).not.toThrow();
    expect(() => speaker.cancel()).not.toThrow();
  });

  it("does not throw when the browser throws", () => {
    const f = fakeSynth();
    f.synth.speak = () => {
      throw new Error("boom");
    };
    expect(() => createSpeaker(f.synth, makeUtterance).speak("Hi")).not.toThrow();
  });
});

describe("createFakeSpeaker", () => {
  it("records spoken text and cancels first", () => {
    const fake = createFakeSpeaker();
    fake.speak("Hi");
    expect(fake.spoken).toEqual(["Hi"]);
    expect(fake.calls).toEqual(["cancel", "speak"]);
  });
});
