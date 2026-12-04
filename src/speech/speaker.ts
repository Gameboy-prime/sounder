/**
 * Speaker: speechSynthesis behind a small interface.
 *
 * Quirks handled here:
 *   - Voices can load late (Chrome, Safari): listen for `voiceschanged`.
 *   - Chrome stops long utterances: speak in chunks (see chunk.ts).
 *   - Safari and Chrome can drop or double speech if a queue is left running:
 *     always `cancel()` before speaking.
 *   - Chrome can garbage-collect an utterance before it ends and then never fires
 *     its events: keep a reference until the next speak.
 */

import { chunkForSpeech } from "./chunk";
import type { FakeSpeaker, Speaker, SpeechSynthesisLike } from "./types";

export function createSpeaker(
  synth: SpeechSynthesisLike | null,
  createUtterance: (text: string) => SpeechSynthesisUtterance = (text) =>
    new SpeechSynthesisUtterance(text),
): Speaker {
  let voices: readonly SpeechSynthesisVoice[] = [];
  let voiceURI: string | null = null;
  let rate = 1;
  let pitch = 1;
  let inFlight: SpeechSynthesisUtterance[] = [];
  const listeners = new Set<() => void>();

  function readVoices(): void {
    if (!synth) return;
    try {
      voices = [...synth.getVoices()];
    } catch {
      // No voices reads as speech unavailable, which the screens explain on screen.
      voices = [];
    }
    for (const listener of [...listeners]) listener();
  }

  if (synth) {
    readVoices();
    synth.addEventListener("voiceschanged", readVoices);
  }

  return {
    speak(text) {
      if (!synth) return;
      const chunks = chunkForSpeech(text);
      if (chunks.length === 0) return;
      try {
        synth.cancel();
        const chosen =
          voiceURI === null ? undefined : voices.find((voice) => voice.voiceURI === voiceURI);
        inFlight = chunks.map((chunk) => {
          const utterance = createUtterance(chunk);
          utterance.rate = rate;
          utterance.pitch = pitch;
          if (chosen) {
            utterance.voice = chosen;
            utterance.lang = chosen.lang;
          }
          return utterance;
        });
        for (const utterance of inFlight) synth.speak(utterance);
      } catch {
        // A browser that throws here has nothing more we can do; the message stays on screen.
      }
    },
    cancel() {
      if (!synth) return;
      try {
        synth.cancel();
      } catch {
        // Cancelling when nothing is speaking may throw in some browsers; there is nothing to stop.
      }
      inFlight = [];
    },
    isAvailable() {
      return synth !== null && voices.length > 0;
    },
    get voices() {
      return voices;
    },
    setVoiceURI(uri) {
      voiceURI = uri;
    },
    setVoiceOptions(options) {
      rate = options.rate;
      pitch = options.pitch;
    },
    subscribeVoices(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/** A speaker for tests: records every call and is always available. */
export function createFakeSpeaker(options?: { available?: boolean }): FakeSpeaker {
  const spoken: string[] = [];
  const calls: ("speak" | "cancel")[] = [];
  const available = options?.available ?? true;
  return {
    spoken,
    calls,
    speak(text) {
      calls.push("cancel", "speak");
      spoken.push(text);
    },
    cancel() {
      calls.push("cancel");
    },
    isAvailable: () => available,
    voices: [],
    setVoiceURI() {},
    setVoiceOptions() {},
    subscribeVoices: () => () => {},
  };
}
