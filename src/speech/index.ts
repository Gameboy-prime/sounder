/**
 * Speech layer public surface
 *
 * Wraps the Web Speech API (speechSynthesis) and the Web Audio API behind small
 * interfaces so they can be faked in tests.
 *
 * Implemented: speaker (with chunking), sound service (sidetone, sounder, four cues).
 * Later specs: alarm.
 *
 * All audio is synthesised via Web Audio API. No audio files.
 * Every sound cue has a matching visual cue (rule 7, one-switch.md).
 */

export type {
  AudioContextLike,
  AudioInterface,
  AudioParamLike,
  CueName,
  FakeSpeaker,
  GainLike,
  OscillatorLike,
  SoundMode,
  SoundService,
  Speaker,
  SpeechSynthesisLike,
} from "./types";
export { chunkForSpeech, DEFAULT_CHUNK_LENGTH } from "./chunk";
export { createFakeSpeaker, createSpeaker } from "./speaker";
export {
  CUE_PATTERNS,
  ENVELOPE_SECONDS,
  SIDETONE_HZ,
  createBrowserAudioContext,
  createSoundService,
} from "./sound-service";
