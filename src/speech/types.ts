/**
 * Speech layer types.
 */

export type SoundMode = "tone" | "sounder" | "off";

export interface SpeechInterface {
  speak(text: string): void;
  stop(): void;
  voices(): SpeechSynthesisVoice[];
}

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
