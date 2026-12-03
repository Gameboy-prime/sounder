# Implementation Plan: Morse Engine

## Overview

Implement the pure TypeScript engine in `src/engine/`: config, effective timing, codec, classifier, adaptive, keyer and scan, with example-based and property-based tests next to each module. No module uses React, the DOM, browser APIs, randomness or clocks. Tasks 1 to 13 built the first version. Tasks 14 to 22 come from code review: they wire adaptation into behaviour, correct the adaptive algorithm and the keyer's space and bounce handling, and add Properties 11 to 14.

## Tasks

- [x] 1. Types and config
  - [x] 1.1 Define all types in `src/engine/types.ts`
    - `Element`, `PressResult`, `SwitchSource`, `CommandCode`, `DecodeResult`, `TimingConfig`, `KeyerEvent` (with optional `switchId`), `KeyerOutput` (including `element` with the sequence so far, and `rejected` with the discarded sequence), `KeyerState`, `AdaptiveState`, `ScanState`, `ScanEvent`, `ScanResult`, each with JSDoc giving defaults and ranges.
    - _Requirements: 1.1, 1.2, 4.8, 5.1, 6.1, 7.1, 8.6, 9.1–9.6_
  - [x] 1.2 Implement `src/engine/config.ts`
    - `clampTimingConfig(config: Partial<TimingConfig>): TimingConfig` fills missing fields with keyboard defaults and clamps every field to its range.
    - `defaultTimingConfig(source)` returns the defaults, with minimum press 30 ms, or 250 ms for `blink`.
    - _Requirements: 9.7, 9.8_

- [x] 2. Codec with example tests
  - [x] 2.1 Implement `src/engine/codec.ts`
    - Table of 57 entries: 26 letters, 10 digits, the 16 punctuation characters and the 5 command codes.
    - `encode` returns one sequence per character and `[]` for a space; `decode` returns a `DecodeResult`; `normalise` trims, upper-cases, drops unsupported characters and collapses spaces; export `SUPPORTED_CHARS`.
    - _Requirements: 1.1–1.6, 2.1–2.4_
  - [x] 2.2 Write `src/engine/codec.test.ts`
    - Known letters, digits, punctuation, each command code, `no-match`, empty input, the space marker, and `normalise`.
    - _Requirements: 1.4–1.6, 2.2–2.4_

- [x] 3. Codec property tests (`src/engine/codec.property.test.ts`)
  - Property 1 (round trip), single-word and multi-word, with no early exits.
  - Property 2 (no collisions) across all 57 entries, including command against command and command against character.
  - _Requirements: 1.3, 2.1, 10.3, 10.4_

- [x] 4. Classifier with example tests
  - [x] 4.1 Implement `src/engine/classifier.ts`
    - Four exclusive, exhaustive branches: `ignored`, `dot`, `dash`, `long-hold`.
    - _Requirements: 3.2–3.7_
  - [x] 4.2 Write `src/engine/classifier.test.ts`
    - Each boundary: 0, just under and at the minimum press, at the dot/dash threshold, at the long hold, scaling with the unit.
    - _Requirements: 3.3–3.6_

- [x] 5. Classifier property tests (`src/engine/classifier.property.test.ts`)
  - Property 7 (one press, one meaning) over durations and generated configs, checking the result predicted by the boundaries.
  - _Requirements: 3.2, 10.9_

- [x] 6. Adaptive with example tests
  - [x] 6.1 Implement `src/engine/adaptive.ts`
    - `MAX_HISTORY = 20`, `resetAdaptive`, `updateAdaptive` with clustering on the sorted window at the largest ratio gap.
    - _Requirements: 4.1, 4.2, 4.5, 4.6, 4.8, 4.9, 4.12_
  - [x] 6.2 Write `src/engine/adaptive.test.ts`
    - Reset values, disabled updates, too few presses, a unimodal window, convergence on clean clusters, window trimming.
    - _Requirements: 4.2, 4.5, 4.6, 4.9–4.12_

- [x] 7. Adaptive property tests (`src/engine/adaptive.property.test.ts`)
  - Property 4 (convergence) and Property 5 (bounds). Both were rewritten in tasks 15 and 20.
  - _Requirements: 4.3, 4.4, 10.6, 10.7_

- [x] 8. Scan with example tests
  - [x] 8.1 Implement `src/engine/scan.ts`
    - `reduce` for `next` (with wrap), `choose` and `back`; `updateListLength`; empty-list safety.
    - _Requirements: 7.1–7.9_
  - [x] 8.2 Write `src/engine/scan.test.ts`
    - Wrap, empty list, choose, back, clamping on a shorter list.
    - _Requirements: 7.2–7.9_

- [x] 9. Scan property tests (`src/engine/scan.property.test.ts`)
  - Property 10: index validity from any start, full rotation after `n` and `2n` steps, empty-list safety.
  - _Requirements: 7.3–7.5, 7.9, 10.12_

- [x] 10. Keyer with example tests
  - [x] 10.1 Implement `src/engine/keyer.ts`
    - Explicit branch for every phase and event pair, with no try/catch.
    - `element` output on every dot or dash `up`; a long hold commits the pending sequence first; `rejected` carries the sequence; two-switch mapping with the minimum press and long hold on both switches.
    - _Requirements: 5.1, 5.3, 5.5, 5.7–5.10, 5.14, 6.1, 6.2_
  - [x] 10.2 Write `src/engine/keyer.test.ts`
    - Element on up, character after the letter pause, space after the word pause, repeated down, unmatched up, sub-minimum press, SOS command, rejected sequence, long hold with and without a pending sequence, two-switch dots, dashes and long holds, no leading space.
    - _Requirements: 5.3–5.10, 6.1, 6.2_

- [x] 11. Keyer property tests (`src/engine/keyer.property.test.ts`)
  - Property 3 (timing tolerance), Property 6 (totality and sub-minimum suppression), Property 8 (two-switch equivalence), Property 9 (single space). Properties 3, 6, 8 and 9 were widened in task 20.
  - _Requirements: 5.9–5.11, 5.13, 6.3, 10.5, 10.8, 10.10, 10.11_

- [x] 12. Public API (`src/engine/index.ts`)
  - Named re-exports of every public type and function, with a module JSDoc; no default exports; no imports from outside `src/engine/`.
  - _Requirements: 8.1–8.7_

- [x] 13. Checkpoint: first version
  - `npm run check` passes with all ten invariant properties.

- [x] 14. Effective timing
  - [x] 14.1 Implement `src/engine/effective-timing.ts`
    - `effectiveTiming(config, adaptive)` returns unit, dot/dash threshold, long hold, letter pause, word pause (or null) and minimum press in ms.
    - Uses config values when `adaptive` is null or not calibrated. When calibrated, the unit is `unitEstimate`, the threshold is `adaptive.threshold`, and every unit-based timing scales with the learned unit. The minimum press never scales.
    - _Requirements: 11.1–11.5_
  - [x] 14.2 Route the classifier through effective timing
    - Add `classifyPress(durationMs, timing)`; make `classify(durationMs, config, adaptive?)` resolve `effectiveTiming` first.
    - _Requirements: 3.1–3.7_
  - [x] 14.3 Route the keyer through effective timing
    - `reduce` resolves `effectiveTiming` once per event and uses it for classification, the letter pause, the word pause and the long hold.
    - _Requirements: 5.2_

- [x] 15. Adaptive algorithm revision
  - [x] 15.1 Update `src/engine/adaptive.ts` and `AdaptiveState`
    - Add the `calibrated` flag, set on the first accepted split.
    - Set the threshold to the geometric mean of the dot-cluster and dash-cluster medians, bounded to [1.1, 3] × the unit.
    - Remove the 25 percent step limit.
    - Lower the minimum median ratio from 1.8 to 1.6.
    - _Requirements: 4.8, 4.10, 4.11, 4.12_
  - [x] 15.2 Update `src/engine/adaptive.test.ts`
    - Replace the step-limit and 1.5 × unit tests with geometric-mean and one-step convergence tests.
    - _Requirements: 4.11_
  - [x] 15.3 Restore Property 4 exactly as specified in `src/engine/adaptive.property.test.ts`
    - Generate operators with D in [2.2 d, 4.5 d], 15 percent jitter, any starting unit whose long hold exceeds 1.15 D, and windows of exactly the stated size (at least 12 presses, at least 3 of each).
    - Remove the early exit when the estimate had not moved; assert `calibrated`.
    - Add the worst case: every dot at 1.15 d, every dash at 0.85 × 2.2 d.
    - Check that Property 4 fails with the ratio guard put back to 1.8.
    - _Requirements: 4.3, 10.2, 10.6_
  - [x] 15.4 Property 14 (estimate robustness) in `src/engine/adaptive.property.test.ts`
    - One press of any duration added to a window of 5 to 9 presses of each kind changes the unit by at most 25 percent.
    - _Requirements: 4.7, 10.16_

- [x] 16. Keyer revision
  - [x] 16.1 Replace `messageHasContent` and `spaceEmitted` with `spaceArmed` in `KeyerState` and `keyer.ts`
    - Arm only on a character commit while word pause is on; clear on a command, a rejected sequence, a long hold or an accepted press; leave it alone on `down`.
    - _Requirements: 5.6, 5.12, 5.13, 5.16_
  - [x] 16.2 Leave timing alone on an ignored press
    - An ignored press keeps `lastUpTime`, the sequence and `spaceArmed`, and restores the phase it interrupted.
    - _Requirements: 5.15_
  - [x] 16.3 Stamp commits with the moment the pause ran out
    - Pause commits at `lastUpTime + letterPauseMs`; spaces at `lastUpTime + wordPauseMs`; commits forced by a long hold at the `up` time. Document this on `KeyerOutput`.
    - _Requirements: 5.17_
  - [x] 16.4 Regression examples in `src/engine/keyer.test.ts`
    - A Delete command and a pause add no space; a Space command and a pause add no timing space; a bounce during the letter pause does not delay the commit; word pause off adds no space, and turning it back on adds none retroactively.
    - _Requirements: 5.12, 5.15, 5.16, 10.17_

- [x] 17. Shared test generators (`src/engine/test-helpers.ts`)
  - Operator generator (d in [60, 600] ms, D in [2.2 d, 4.5 d], starting unit in range with 1.15 D below its long hold), jitter streams weighted to the extremes, warm-up presses, and text keyed in the operator's rhythm with gaps scaled to d.
  - _Requirements: 4.13, 5.15_

- [x] 18. Property 11 (adaptation end to end) in `src/engine/keyer.property.test.ts`
  - Warm up with at least 12 presses (at least 3 of each), settle, key multi-word text in the operator's rhythm with adaptation on, and assert exact decoding with nothing rejected.
  - Check that it fails when `effectiveTiming` ignores the adaptive state.
  - _Requirements: 4.13, 10.13_

- [x] 19. Property 12 (bounce immunity) in `src/engine/keyer.property.test.ts`
  - Insert any number of sub-minimum presses into the gaps of a keyed stream; assert identical outputs, including timestamps, and identical adaptive state, with adaptation off and on.
  - Check that it fails when an ignored press resets `lastUpTime`.
  - _Requirements: 5.15, 10.14_

- [x] 20. Property 13 (space follows character), and tightening of the older properties
  - [x] 20.1 Property 13 in `src/engine/keyer.property.test.ts`
    - Structured streams of characters, command codes, unknown sequences, long holds and bounces, with every gap length, word pause on and off, adaptation on and off; and arbitrary event streams. Every space must follow a character.
    - Check that it fails when commands arm a space.
    - _Requirements: 5.12, 10.15_
  - [x] 20.2 Remove early exits from Properties 1, 3, 6, 8 and 9
    - Sub-minimum presses are generated below the minimum, not filtered. A stream with no characters must have no spaces.
    - _Requirements: 10.2_
  - [x] 20.3 Widen Properties 3 and 8 to multi-word text
    - Property 3 draws every press and gap from its whole tolerance band, including word gaps. Property 8 uses two-switch presses of any length between the minimum press and the long hold, and checks the measured press length.
    - _Requirements: 5.11, 6.3_
  - [x] 20.4 Rewrite Property 5 over out-of-range configs and the effective timings
    - _Requirements: 4.4, 10.7_
  - [x] 20.5 Keep counter-examples as regression examples
    - The 561 ms starting unit, the worst-case median ratio, and two-switch presses measured exactly at the long hold and just under the minimum press.
    - _Requirements: 10.17_

- [x] 21. Public API update (`src/engine/index.ts`)
  - Export `effectiveTiming`, `EffectiveTiming` and `classifyPress`; document typical use per switch source.
  - _Requirements: 8.6, 8.7, 11.1_

- [x] 22. Checkpoint: review fixes
  - `npm run check` passes (typecheck, lint, tests), and all fourteen properties pass on repeated runs with fresh seeds.

## Notes

- All property-based test tasks are required.
- The engine is imported only through `src/engine/index.ts`. `test-helpers.ts` is imported only by tests.
- No code outside `src/engine/` is changed by this spec.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2", "2.1", "8.1"] },
    { "id": 2, "tasks": ["2.2", "8.2"] },
    { "id": 3, "tasks": ["3", "4.1", "9"] },
    { "id": 4, "tasks": ["4.2"] },
    { "id": 5, "tasks": ["5", "6.1"] },
    { "id": 6, "tasks": ["6.2"] },
    { "id": 7, "tasks": ["7"] },
    { "id": 8, "tasks": ["10.1"] },
    { "id": 9, "tasks": ["10.2"] },
    { "id": 10, "tasks": ["11"] },
    { "id": 11, "tasks": ["12"] },
    { "id": 12, "tasks": ["13"] },
    { "id": 13, "tasks": ["14.1", "15.1"] },
    { "id": 14, "tasks": ["14.2", "14.3", "15.2", "17"] },
    { "id": 15, "tasks": ["15.3", "15.4", "16.1", "16.2", "16.3"] },
    { "id": 16, "tasks": ["16.4", "18", "19", "20.1"] },
    { "id": 17, "tasks": ["20.2", "20.3", "20.4", "20.5"] },
    { "id": 18, "tasks": ["21"] },
    { "id": 19, "tasks": ["22"] }
  ]
}
```
