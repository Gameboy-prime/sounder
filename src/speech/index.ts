/**
 * Speech layer public surface
 *
 * Wraps the Web Speech API (speechSynthesis) and the Web Audio API
 * behind small interfaces so they can be faked in tests.
 *
 * Modules to implement:
 *   synthesiser — speak(text), stop(), voices(), interface over speechSynthesis
 *   sidetone    — 620 Hz sine tone, on while switch is down (5 ms attack/release)
 *   sounder     — click on down, clack on up (like the telegraph instrument)
 *   alarm       — loud, slow SOS pattern with full-screen message trigger
 *   cues        — quiet cues: letter committed, rejected, menu opened, item chosen
 *
 * All audio is synthesised via Web Audio API. No audio files.
 * Every sound cue has a matching visual cue (rule 7, one-switch.md).
 */

export type {} from "./types";
