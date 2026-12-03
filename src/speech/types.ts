/**
 * Speech layer types.
 *
 * The browser APIs sit behind small interfaces so the rest of the app, and the tests,
 * never touch speechSynthesis or AudioContext directly.
 */

export type SoundMode = "tone" | "sounder" | "off";

/** The part of `speechSynthesis` the Speaker uses. */
export interface SpeechSynthesisLike {
  speak(utterance: SpeechSynthesisUtterance): void;
  cancel(): void;
  getVoices(): SpeechSynthesisVoice[];
  addEventListener(type: "voiceschanged", listener: () => void): void;
  removeEventListener(type: "voiceschanged", listener: () => void): void;
}

export interface Speaker {
  /** Cancels anything still speaking, then speaks `text` in chunks. */
  speak(text: string): void;
  cancel(): void;
  /** False when the browser has no speechSynthesis or no voices. */
  isAvailable(): boolean;
  readonly voices: readonly SpeechSynthesisVoice[];
  setVoiceURI(uri: string | null): void;
  /** Speaking rate and pitch for the next utterance, each 0.5 to 2.0; 1 is the browser default. */
  setVoiceOptions(options: { readonly rate: number; readonly pitch: number }): void;
  /** Called when the list of voices changes. Returns an unsubscribe function. */
  subscribeVoices(listener: () => void): () => void;
}

export interface FakeSpeaker extends Speaker {
  /** Every text passed to `speak`, in order. */
  readonly spoken: readonly string[];
  /** Calls to `speak` and `cancel`, in order, to check the cancel-before-speak rule. */
  readonly calls: readonly ("speak" | "cancel")[];
}

/** Minimal parameter and oscillator shapes, so tests can fake them without DOM types. */
export interface AudioParamLike {
  value: number;
  setValueAtTime(value: number, time: number): unknown;
  linearRampToValueAtTime(value: number, time: number): unknown;
  cancelScheduledValues(time: number): unknown;
}

export interface OscillatorLike {
  type: string;
  readonly frequency: AudioParamLike;
  connect(destination: unknown): unknown;
  disconnect(): void;
  start(time?: number): void;
  stop(time?: number): void;
}

export interface GainLike {
  readonly gain: AudioParamLike;
  connect(destination: unknown): unknown;
  disconnect(): void;
}

export interface AudioContextLike {
  readonly state: string;
  readonly currentTime: number;
  readonly destination: unknown;
  resume(): Promise<void>;
  createOscillator(): OscillatorLike;
  createGain(): GainLike;
  /** Optional members, so fakes without them still fit. The alarm needs them. */
  readonly sampleRate?: number;
  createBuffer?(channels: number, length: number, sampleRate: number): AudioBufferLike;
  createBufferSource?(): BufferSourceLike;
  addEventListener?(type: "statechange", listener: () => void): void;
}

/** The part of an AudioBuffer the alarm writes its samples into. */
export interface AudioBufferLike {
  getChannelData(channel: number): Float32Array;
  copyToChannel?(source: Float32Array, channel: number): void;
}

/** The part of an AudioBufferSourceNode the alarm uses. */
export interface BufferSourceLike {
  buffer: AudioBufferLike | null;
  loop: boolean;
  connect(destination: unknown): unknown;
  start(time?: number): void;
  stop(time?: number): void;
}

/**
 * Whether the Alarm_Sound can be heard. `null` from the service while no Alarm sounds.
 * - playing: the audio context is running and the alarm loop is scheduled.
 * - blocked: the context exists but is suspended (or interrupted) until a user gesture.
 * - unavailable: no audio context, no buffer support, or a Web Audio call failed.
 */
export type AlarmSoundStatus = "playing" | "blocked" | "unavailable";

/** The four quiet cues. Each also has a visual equivalent on the Compose screen. */
export type CueName = "letter-committed" | "rejected" | "menu-opened" | "item-chosen";

export interface SoundService {
  /** Creates the AudioContext on first use and resumes it if suspended. Call on every press. */
  ensureRunning(): void;
  setMode(mode: SoundMode): void;
  startSidetone(): void;
  stopSidetone(): void;
  playSounderDown(): void;
  playSounderUp(): void;
  playLetterCommitted(): void;
  playRejected(): void;
  playMenuOpened(): void;
  playItemChosen(): void;
  /** 0 to 1, for the sidetone, the sounder clicks and the cues. The alarm stays at full gain. */
  setVolume(volume: number): void;
  /** One down and up sound of `mode` at the current volume, whatever mode is set (Requirement 18.3). */
  playSample(mode: SoundMode): void;
  /**
   * Starts the looping Alarm_Sound at full gain in every Sound_Mode, after stopping any
   * sidetone. Does nothing while the alarm already sounds.
   */
  startAlarm(): void;
  /** Ramps the Alarm_Sound to silence over 10 ms and stops it within 20 ms. */
  stopAlarm(): void;
  /** The Alarm_Sound_Status, or null while no Alarm sounds. */
  alarmStatus(): AlarmSoundStatus | null;
  subscribeAlarmStatus(listener: (status: AlarmSoundStatus | null) => void): () => void;
}
