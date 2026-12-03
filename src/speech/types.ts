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
}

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
}

/** Earlier stub kept for later specs (alarm). */
export interface AudioInterface {
  startSidetone(): void;
  stopSidetone(): void;
  playLetterCommitted(): void;
  playRejected(): void;
  playMenuOpen(): void;
  playItemChosen(): void;
  playAlarm(): void;
  stopAlarm(): void;
}
