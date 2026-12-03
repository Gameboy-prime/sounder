# Implementation Plan: Morse Engine

## Overview

Implement the pure TypeScript engine in `src/engine/`: config, effective timing, codec, classifier, adaptive, keyer and scan, with example-based and property-based tests next to each module. No module uses React, the DOM, browser APIs, randomness or clocks. Tasks 1 to 13 built the first version. Tasks 14 to 22 come from code review: they wire adaptation into behaviour, correct the adaptive algorithm and the keyer's space and bounce handling, and add Properties 11 to 14. Tasks 23 to 26 add Farnsworth spacing (the pause floor, Property 15) from hands-on review.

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

### Follow-up: Farnsworth spacing

From hands-on review: with quick 120 ms dots and about a second between letters, every letter got a space, because the word pause scaled down to 9 × 120 ms = 1.08 s. Adaptation keeps reading presses at the operator's speed, but the long hold, letter pause and word pause never drop below their configured values.

- [x] 23. Pause floor in the engine
  - [x] 23.1 Apply the floor in `effectiveTiming` (`src/engine/effective-timing.ts`)
    - When calibrated, compute `longHoldThresholdMs`, `letterPauseMs` and `wordPauseMs` from `Math.max(adaptive.unitEstimate, config.unitMs)`; `unitMs` stays `unitEstimate` and `dotDashThresholdMs` stays `adaptive.threshold`. The uncalibrated and null paths are unchanged.
    - Rewrite the module and function JSDoc, which now say every unit-based timing scales with the learned unit, to describe Farnsworth spacing. Correct any JSDoc in `src/engine/types.ts` and `src/engine/index.ts` that says the same.
    - _Requirements: 4.14, 11.3_
  - [x] 23.2 Write `src/engine/effective-timing.test.ts`
    - Null and uncalibrated states return config timings; calibrated faster than configured (estimate 120 ms, unit 240 ms, threshold 208 ms) gives unit 120 ms, threshold 208 ms, long hold 1680 ms, letter pause 960 ms, word pause 2160 ms; calibrated slower (estimate 480 ms) gives 3360, 1920 and 4320 ms; word pause null stays null; minimum press never changes.
    - _Requirements: 4.14, 11.2, 11.3, 11.4_
  - [x] 23.3 Property 15 (pause floor) in `src/engine/effective-timing.property.test.ts`
    - **Property 15: Pause floor (Farnsworth spacing)**
    - Out-of-range configs clamped with `clampTimingConfig`, word pause on and off; adaptive states null, uncalibrated and calibrated, with half the estimates well below the configured unit. Assert each floor, `unitMs === unitEstimate` when calibrated, and threshold below the long hold.
    - Check that it fails with the floor removed (the old `units × unitMs`), and record the counter-example.
    - **Validates: Requirements 4.14, 10.18**
  - [x] 23.4 Update the upper bounds in Property 5 (`src/engine/adaptive.property.test.ts`)
    - Keep every lower bound in units of `timing.unitMs`. Bound the long hold, letter pause and word pause above by their maximum units × `Math.max(timing.unitMs, config.unitMs)`. Leave every other assertion as it is.
    - **Property 5: Adaptive bounds**
    - **Validates: Requirements 4.4**
  - [x] 23.5 Lengthen the keyed gaps for Property 11 (`src/engine/test-helpers.ts`, `src/engine/keyer.property.test.ts`)
    - Give `keyText` the `TimingConfig` (or its unit, letter pause units and word pause units) and draw gaps between letters from `max(5 d, 1.25 × letterPauseUnits × unitMs)` to `max(7 d, 0.75 × wordPauseUnits × unitMs)`, gaps between words from at least `max(11.5 d, 1.25 × wordPauseUnits × unitMs)`, and the final tick from the letter band. Gaps inside a letter stay 0.25 d to 1.25 d. Update the `keyText` doc comment with the new bands.
    - Pass `operatorConfig(op)` from the Property 11 and Property 12 callers. Do not change their assertions.
    - Re-check that Property 11 still fails when `effectiveTiming` ignores the adaptive state.
    - **Property 11: Adaptation end to end**
    - **Validates: Requirements 4.13**
  - [x] 23.6 Farnsworth regression example in `src/engine/keyer.test.ts`
    - The reported case: default keyboard config (unit 240 ms), adaptation on, a warm-up of at least 12 presses with 120 ms dots and 360 ms dashes, then several letters with 1100 ms from the last `up` of one letter to the first `down` of the next. Expect each character and no `space`; then a 2400 ms pause gives exactly one `space`.
    - Confirm it fails against the old scaling (word pause 1080 ms).
    - _Requirements: 4.14, 10.17_

- [x] 24. End-to-end helpers
  - [x] 24.1 Remove the adapted-timing workaround from `tests/e2e/helpers/switch.ts` and its callers
    - Delete `SAFE_PAUSE`. Update the `PRESS` comment to say the long hold (1680 ms), letter pause (960 ms) and word pause (2160 ms) hold at their configured values however adaptation settles, so `PRESS.letterPause` (1100 ms, 1220 ms after the gap) always commits a letter and never adds a space.
    - In `keyLetters`, drop the comment that a long run needs a shorter `pauseMs`; keep the `pauseMs` parameter with its `PRESS.letterPause` default.
    - Replace every `SAFE_PAUSE` argument with the default in `tests/e2e/compose-design.spec.ts`, `tests/e2e/screenshots.spec.ts`, `tests/e2e/compose-a11y.spec.ts` and `tests/e2e/compose-suggestions.spec.ts`, and remove the `SAFE_PAUSE` imports and the header comment in `compose-suggestions.spec.ts` that explains it.
    - _Requirements: 4.14_
  - [x] 24.2 Switch-only regression in `tests/e2e/compose-spacing.spec.ts`
    - `openApp`, `wake`, then `keyLetters(page, "HELLOTHERE", 980)` (1100 ms from each letter's last `up`; adaptation calibrates during the first O, so the old scaling would add a space after every later letter). Read the raw `textContent()` of `message-text` and expect exactly "Hellothere", since `toHaveText` normalises whitespace. Space keydown and keyup only.
    - Confirm it fails against the old scaling.
    - _Requirements: 4.14_

- [x] 25. Checkpoint: Farnsworth spacing
  - Run `npm run check`, then `npm run test:e2e` for `compose-spacing`, `compose-suggestions`, `compose-a11y`, `compose-design` and the rest of `tests/e2e/`. All fifteen engine properties pass. Ensure all tests pass, ask the user if questions arise.

- [x] 26. Build log
  - Append one row to the end of `docs/build-log.md` for the Farnsworth follow-up: what changed and any counter-example from 23.3 or 23.6.
  - _Requirements: 10.17_

## Notes

- All property-based test tasks are required.
- The engine is imported only through `src/engine/index.ts`. `test-helpers.ts` is imported only by tests.
- No code outside `src/engine/` is changed by this spec, except tasks 24.1 and 24.2 (`tests/e2e/`) and task 26 (`docs/build-log.md`).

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
    { "id": 19, "tasks": ["22"] },
    { "id": 20, "tasks": ["23.1"] },
    { "id": 21, "tasks": ["23.2", "23.3", "23.4", "23.5", "23.6", "24.1"] },
    { "id": 22, "tasks": ["24.2"] },
    { "id": 23, "tasks": ["25"] },
    { "id": 24, "tasks": ["26"] }
  ]
}
```
