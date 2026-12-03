/**
 * Speech layer public surface
 *
 * Wraps the Web Speech API (speechSynthesis) and the Web Audio API behind small
 * interfaces so they can be faked in tests.
 *
 * Implemented: speaker (with chunking), sound service (sidetone, sounder, four cues and the
 * looping two-tone Alarm_Sound).
 *
 * All audio is synthesised via Web Audio API. No audio files.
 * Every sound cue has a matching visual cue (rule 7, one-switch.md).
 */

export type {
  AlarmSoundStatus,
  AudioBufferLike,
  AudioContextLike,
  AudioParamLike,
  BufferSourceLike,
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
  ALARM_STOP_AFTER_SECONDS,
  CUE_PATTERNS,
  ENVELOPE_SECONDS,
  SIDETONE_HZ,
  createBrowserAudioContext,
  createSoundService,
} from "./sound-service";
export {
  ALARM_GAIN,
  ALARM_HIGH_HZ,
  ALARM_LOW_HZ,
  ALARM_RAMP_SECONDS,
  ALARM_STOP_SECONDS,
  ALARM_TONE_SECONDS,
  renderAlarmCycle,
} from "./alarm-sound";
