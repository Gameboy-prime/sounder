/**
 * Morse engine — public API.
 *
 * The engine is the pure-logic core of Sounder. It lives entirely in
 * src/engine/ and has no imports from React, the DOM, or any other src/
 * folder. Every module (config, effective timing, codec, classifier,
 * adaptive, keyer, scan, alarm machine, lesson engine) is pure TypeScript functions and reducers. Time is never read from the
 * clock; it arrives only through event timestamps injected by the caller.
 *
 * Import everything the rest of the app needs from this single path:
 *   import { encode, decode, effectiveTiming, keyerReduce, ... } from "./engine/index.js"
 *
 * Typical use by the input layer, per switch source:
 *   const config = clampTimingConfig(settings);        // or defaultTimingConfig(source)
 *   let adaptive = resetAdaptive(config);              // or null when adaptation is off
 *   let keyer = initialKeyerState();
 *   const r = keyerReduce(keyer, event, config, adaptive);
 *   keyer = r.state; adaptive = r.adaptive;            // then act on r.outputs
 *   effectiveTiming(config, adaptive)                  // the timings in force, for the hold meter
 *
 * No default exports. No DOM. No React. No clocks. No randomness.
 */

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type {
  Element,
  PressResult,
  SwitchSource,
  CommandCode,
  DecodeResult,
  TimingConfig,
  KeyerEvent,
  KeyerOutput,
  KeyerState,
  AdaptiveState,
  ScanState,
  ScanEvent,
  ScanResult,
} from "./types.js";

// ---------------------------------------------------------------------------
// Config helpers
// ---------------------------------------------------------------------------

export { clampTimingConfig, defaultTimingConfig } from "./config.js";

// ---------------------------------------------------------------------------
// Effective timing
// ---------------------------------------------------------------------------

export { effectiveTiming } from "./effective-timing.js";
export type { EffectiveTiming } from "./effective-timing.js";

// ---------------------------------------------------------------------------
// Codec
// ---------------------------------------------------------------------------

export { encode, decode, normalise, SUPPORTED_CHARS } from "./codec.js";

// ---------------------------------------------------------------------------
// Classifier
// ---------------------------------------------------------------------------

export { classify, classifyPress } from "./classifier.js";

// ---------------------------------------------------------------------------
// Adaptive timing
// ---------------------------------------------------------------------------

export { resetAdaptive, updateAdaptive, MAX_HISTORY } from "./adaptive.js";

// ---------------------------------------------------------------------------
// Keyer reducer
// ---------------------------------------------------------------------------

export { initialKeyerState, reduce as keyerReduce } from "./keyer.js";

export type { KeyerReducerResult } from "./keyer.js";

// ---------------------------------------------------------------------------
// Scan reducer
// ---------------------------------------------------------------------------

export { reduce as scanReduce, updateListLength } from "./scan.js";

// ---------------------------------------------------------------------------
// Alarm reducer (phrases-and-alarm spec)
// ---------------------------------------------------------------------------

export { alarmHoldElapsed, alarmReduce, initialAlarmState } from "./alarm-machine.js";
export type {
  AlarmEvent,
  AlarmOutput,
  AlarmPress,
  AlarmResult,
  AlarmState,
} from "./alarm-machine.js";

// ---------------------------------------------------------------------------
// Lesson reducer (settings-and-learn spec)
// ---------------------------------------------------------------------------

export {
  buildTargets,
  currentTarget,
  lessonReduce,
  startGuide,
  startLesson,
} from "./lesson-engine.js";
export type {
  LessonEffect,
  LessonEvent,
  LessonResult,
  LessonState,
  LessonTarget,
} from "./lesson-engine.js";
