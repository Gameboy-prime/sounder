/**
 * Speech layer public surface: what other folders use.
 *
 * Wraps the Web Speech API (speechSynthesis) and the Web Audio API behind small interfaces so
 * they can be faked in tests. All audio is synthesised; there are no audio files. Every sound
 * cue has a matching visual cue (one-switch.md rule 7).
 */

export type {
  AlarmSoundStatus,
  FakeSpeaker,
  SoundMode,
  SoundService,
  Speaker,
  SpeechSynthesisLike,
} from "./types";
export { createFakeSpeaker, createSpeaker } from "./speaker";
export { createBrowserAudioContext, createSoundService } from "./sound-service";
