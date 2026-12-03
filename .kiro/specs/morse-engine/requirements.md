# Requirements Document

## Introduction

The Morse engine is the pure-logic core of Sounder. It turns switch press durations into Morse elements, decodes element sequences into characters and commands, learns the operator's timing, and drives menu scanning. The engine is pure TypeScript in `src/engine/`: no DOM, no React, no browser APIs, no randomness and no internal clocks. All time arrives through event timestamps injected by the caller.

The engine has these modules:

1. **Codec**: the International Morse table plus five command codes, with `encode`, `decode` and `normalise`.
2. **Config**: timing defaults per switch source and clamping of timing settings.
3. **Effective timing**: resolves the timings actually in force, from the configuration and the learned estimate.
4. **Classifier**: maps a press duration to `dot`, `dash`, `long-hold` or `ignored`.
5. **Adaptive**: learns the operator's unit and dot/dash threshold from recent presses.
6. **Keyer**: a pure reducer over `down`, `up` and `tick` events that emits decoded outputs.
7. **Scan**: a pure reducer for menu scanning with wrap-around.

Each requirement names the engine invariant from `morse-engine.md` it codifies. Every invariant, and every property added in review, is a correctness property tested with fast-check in a `*.property.test.ts` file.

---

## Glossary

- **Codec**: The module holding the Morse table and the `encode`, `decode` and `normalise` functions.
- **Classifier**: The module that maps a press duration in milliseconds to a `PressResult`.
- **Adaptive**: The module that learns the operator's unit and dot/dash threshold from recent presses.
- **Effective timing**: The set of timings in force, in milliseconds, returned by `effectiveTiming(config, adaptive)`.
- **Keyer**: The pure reducer that processes `KeyerEvent` values and emits `KeyerOutput` values.
- **Scan**: The pure reducer that tracks the highlighted item of a list and processes `next`, `choose` and `back`.
- **Operator**: The person keying Morse with the switch.
- **Element**: A `dot` or a `dash`.
- **Unit**: The base length of time. A dot is 1 unit and a dash is 3. `unitMs = 1200 / wpm` (PARIS standard).
- **Press**: One switch down followed by one switch up. Its duration decides its classification.
- **Bounce**: A press shorter than the minimum press, caused by switch bounce or tremor.
- **Sequence**: The elements keyed since the last commit.
- **Commit**: Turning the pending sequence into a `character`, `command` or `rejected` output.
- **Letter pause**: The silence after which the pending sequence is committed.
- **Word pause**: The longer silence after which one space is added.
- **Command code**: One of five Morse sequences that triggers an editor action instead of a printable character.
- **Switch source**: The input device: `keyboard`, `pointer`, `gamepad` or `blink`. Each source has its own `TimingConfig` and `AdaptiveState`, held by the caller.
- **Minimum press**: The shortest press treated as intentional; anything shorter is `ignored`.
- **Window**: The most recent dot and dash press durations held by the Adaptive module, at most 20.
- **Dot cluster, dash cluster**: The two groups the Adaptive module splits the window into.
- **Calibrated**: The Adaptive state after a cluster split has been accepted at least once.
- **Normalised text**: Text upper-cased, with leading and trailing spaces removed, internal runs of spaces collapsed to one, and only supported characters kept.
- **DecodeResult**: `{ kind: "character"; value: string }`, `{ kind: "command"; value: CommandCode }` or `{ kind: "no-match" }`.
- **TimingConfig**: The injected timing settings defined in `src/engine/types.ts`.
- **PressResult**: `dot | dash | long-hold | ignored`.
- **KeyerEvent**: `down`, `up` or `tick`, each with a timestamp and an optional `switchId`.
- **KeyerOutput**: `element`, `character`, `space`, `command`, `long-hold` or `rejected`.
- **SwitchSource**: `"keyboard" | "pointer" | "gamepad" | "blink"`.
- **Engine**: The public module `src/engine/index.ts`.

---

## Requirements

### Requirement 1: Morse Code Table

**User Story:** As the Sounder application, I want a complete Morse code table, so that every character the operator can key has exactly one unambiguous encoding.

#### Acceptance Criteria

1. THE Codec SHALL contain encodings for the 26 letters A to Z (case-insensitive), the 10 digits 0 to 9 and the 16 punctuation characters `. , ? ' ! / ( ) & : ; = - _ " @`, totalling 52 character entries.
2. THE Codec SHALL contain exactly five command code entries: `..--` Space, `.-.-` Delete last character, `---.` Delete last word, `.-.-.` Speak (prosign AR) and `...---...` Alarm (SOS), totalling 57 entries.
3. **[Invariant 2: No collisions]** THE Codec SHALL give every one of the 57 entries a sequence that differs from every other entry, comparing characters with characters, commands with characters and commands with commands.
4. WHEN `encode` is called with text, THE Codec SHALL return one element sequence per character, treating letters as case-insensitive, and SHALL encode each word space as the word-boundary marker `[]`.
5. WHEN `decode` is called with a sequence that matches a table entry, THE Codec SHALL return a `DecodeResult` of kind `"character"` with the character, or of kind `"command"` with the `CommandCode`.
6. WHEN `decode` is called with a sequence that matches no table entry, THE Codec SHALL return a `DecodeResult` of kind `"no-match"` and SHALL NOT return any character or command.

---

### Requirement 2: Codec Round Trip

**User Story:** As a developer, I want decoding encoded text to give back the normalised text, so that I can trust the codec to be lossless.

#### Acceptance Criteria

1. **[Invariant 1: Round trip]** FOR ALL texts over the supported alphabet, including multi-word texts, decoding each sequence returned by `encode` and reading each `[]` marker as a space SHALL produce the normalised text.
2. WHEN `encode` is called with an empty string, THE Codec SHALL return an empty array.
3. WHEN `decode` is called with an empty sequence, THE Codec SHALL return a `DecodeResult` of kind `"no-match"`.
4. THE Codec SHALL export `normalise(text)`, which upper-cases, trims leading and trailing spaces, removes unsupported characters and collapses internal runs of spaces to one.

---

### Requirement 3: Press Classifier

**User Story:** As the Sounder application, I want a pure function that maps a press duration to exactly one result, so that the keyer can rely on one meaning per press.

#### Acceptance Criteria

1. THE Classifier SHALL export `classify(durationMs, config, adaptive?)`, which classifies against `effectiveTiming(config, adaptive ?? null)`, and `classifyPress(durationMs, timing)`, which classifies against an already resolved `EffectiveTiming`.
2. **[Invariant 7: One press, one meaning]** FOR ALL press durations and FOR ALL valid timings, THE Classifier SHALL return exactly one of `dot`, `dash`, `long-hold` or `ignored`.
3. WHEN a press is shorter than the effective minimum press, THE Classifier SHALL return `ignored`.
4. WHEN a press is at least the minimum press and shorter than the effective dot/dash threshold, THE Classifier SHALL return `dot`.
5. WHEN a press is at least the effective dot/dash threshold and shorter than the effective long-hold threshold, THE Classifier SHALL return `dash`.
6. WHEN a press is at least the effective long-hold threshold, THE Classifier SHALL return `long-hold`.
7. THE Classifier SHALL read timings only from its parameters and SHALL NOT read module-level or global timing values.

---

### Requirement 4: Adaptive Timing

**User Story:** As an operator whose rhythm differs from the defaults, I want the app to learn my dot and dash lengths, so that it reads my presses correctly however fast or slow I key.

#### Acceptance Criteria

1. THE Adaptive module SHALL hold no per-source state of its own; THE caller SHALL keep one `AdaptiveState` per switch source and pass the matching one in.
2. WHEN a press classified as `dot` or `dash` is added, THE Adaptive module SHALL append its duration to the window and keep only the 20 most recent durations. Presses classified as `ignored` or `long-hold` SHALL NOT enter the window.
3. **[Invariant 4: Convergence]** FOR ALL operators with dot length `d` and dash length `D ≥ 2.2 d`, press jitter up to 15 percent, and any starting unit in [60, 1200] ms whose long hold exceeds `1.15 D`, WHEN the window holds at least 12 presses with at least 3 dots and 3 dashes, THE Adaptive module SHALL be calibrated AND its dot/dash threshold SHALL lie strictly between the operator's longest dot (`1.15 d`) and shortest dash (`0.85 D`).
4. **[Invariant 5: Bounds]** FOR ALL press histories and FOR ALL clamped `TimingConfig` values, THE Adaptive module SHALL keep the estimated unit in [60, 1200] ms, AND every effective timing SHALL stay within its configured range in units of the effective unit, except that the long hold, letter pause and word pause, which may be held at their configured values by the pause floor (Requirement 4.14), SHALL stay within their configured ranges in units of the larger of the effective unit and the configured unit.
5. WHEN adaptation is disabled, THE Adaptive module SHALL return the state unchanged.
6. WHEN the state for a source is reset, THE Adaptive module SHALL return an uncalibrated state with an empty window, the configured unit and the configured threshold.
7. **[Robustness]** WHEN one press of any duration is added to a window that holds at least 5 presses in each cluster and fewer than 20 presses, THE Adaptive module SHALL change the estimated unit by at most 25 percent.
8. THE `AdaptiveState` SHALL hold the window, `unitEstimate` in milliseconds clamped to [60, 1200], `threshold` in milliseconds, and a `calibrated` flag that is false until a split has been accepted.
9. WHEN looking for clusters, THE Adaptive module SHALL sort the window and split it at the largest ratio between adjacent durations, AND SHALL consider the split only when that ratio is at least 1.5.
10. THE Adaptive module SHALL accept the split only when each cluster holds at least 3 presses AND the dash-cluster median is at least 1.6 times the dot-cluster median.
11. WHEN the split is accepted, THE Adaptive module SHALL set `unitEstimate` to the dot-cluster median, set `threshold` to the geometric mean of the dot-cluster median and the dash-cluster median (bounded to between 1.1 and 3 times the unit), and set `calibrated` to true.
12. WHEN the split is not accepted, THE Adaptive module SHALL leave `unitEstimate`, `threshold` and `calibrated` unchanged.
13. **[Adaptation end to end]** FOR ALL operators with dot length `d` in [60, 600] ms, dash length `D` in [2.2 d, 4.5 d] and press jitter up to 15 percent, and any starting unit in [60, 1200] ms such that `1.15 D` is below the long-hold threshold in force at the start, with adaptation on, AFTER a warm-up of at least 12 presses with at least 3 dots and 3 dashes, THE Keyer SHALL decode exactly any further text keyed in that operator's rhythm, with presses scaled to `d` and gaps inside the timing tolerance bands of the pauses in force (gaps scaled to `d`, lengthened where the pause floor of Requirement 4.14 holds a pause at its configured value).
14. **[Invariant 11: Pause floor (Farnsworth spacing)]** FOR ALL clamped `TimingConfig` values and FOR ALL `AdaptiveState` values (null, uncalibrated or calibrated), THE effective long hold SHALL be at least `longHoldThresholdUnits × unitMs`, THE effective letter pause SHALL be at least `letterPauseUnits × unitMs`, AND, WHILE word pause is on, THE effective word pause SHALL be at least `wordPauseUnits × unitMs`, using the configured `unitMs`. Adaptation MAY lengthen these three timings for an operator slower than the configured unit AND SHALL NOT shorten them for a faster one. The effective unit and the dot/dash threshold SHALL still follow the estimate in both directions.

---

### Requirement 5: Keyer Reducer

**User Story:** As the Sounder application, I want a pure reducer that turns timestamped switch events into Morse outputs, so that decoding is deterministic, testable and free of side effects.

#### Acceptance Criteria

1. THE Keyer SHALL be a pure reducer `reduce(state, event, config, adaptive)` returning `{ state, outputs, adaptive }`, where `state` is a plain serialisable record.
2. THE Keyer SHALL take every classification and pause decision from `effectiveTiming(config, adaptive)` for that event.
3. WHEN an `up` event ends a press classified as `dot` or `dash`, THE Keyer SHALL append the element to the sequence AND emit an `element` output carrying the element and the sequence so far, at the time of the `up` event.
4. WHEN a `down` event is received, THE Keyer SHALL record the press start AND SHALL emit no `element` output. IF a letter or word pause has elapsed at that moment, THEN THE Keyer SHALL first emit the commit or space that pause produces.
5. WHEN a `tick` or `down` event arrives at least one letter pause after the last accepted press and a sequence is pending, THE Keyer SHALL commit the sequence, emitting `character` for a character, `command` for a command code, or `rejected` carrying the discarded sequence for no match.
6. WHEN a `tick` or `down` event arrives at least one word pause after the last accepted press, AND word pause is on, AND the most recent commit was a character, AND no accepted press has followed it, THE Keyer SHALL emit one `space` output.
7. WHEN an `up` event ends a press classified as `long-hold` and a sequence is pending, THE Keyer SHALL first commit the pending sequence AND THEN emit the `long-hold` output.
8. WHEN a `down` event arrives while a press is in progress, THE Keyer SHALL ignore it and keep the recorded press start.
9. **[Invariant 6: Totality]** FOR ALL event sequences with non-decreasing timestamps, including unmatched ups, repeated downs and zero-length presses, THE Keyer SHALL return a valid state without throwing, by handling every state and event combination explicitly and without a catch-all exception handler.
10. **[Invariant 6: Sub-minimum suppression]** WHEN a press is shorter than the minimum press, THE Keyer SHALL emit no output for that press.
11. **[Invariant 3: Timing tolerance]** FOR ALL texts over the supported alphabet and FOR ALL units in [60, 1200] ms, with adaptation off, WHEN every press is within 25 percent of its ideal length, every gap inside a letter is shorter than 75 percent of the letter pause, every gap between letters is at least 1.25 times the letter pause and at most 75 percent of the word pause, and every gap between words is at least 1.25 times the word pause, THE Keyer SHALL decode exactly that text.
12. **[Space follows character]** FOR ALL event sequences, THE Keyer SHALL emit a `space` output only when the output immediately before it is a `character`. A command, a rejected sequence or a long hold SHALL NOT be followed by a timing space until another character is committed.
13. **[Invariant 9: Single space]** FOR ALL pause lengths, THE Keyer SHALL add at most one space per pause AND SHALL NOT emit a space before the first character of a message.
14. THE Keyer SHALL NOT call `Date.now()`, `performance.now()` or `setTimeout`.
15. **[Bounce immunity]** FOR ALL valid keying streams, inserting any number of presses shorter than the minimum press into the gaps SHALL NOT change the outputs or the adaptive state. An ignored press SHALL leave the gap timer and the pending sequence exactly as they were.
16. WHILE `wordPauseUnits` is null, THE Keyer SHALL NOT emit a space from timing AND SHALL NOT arm one. WHEN word pause is turned back on, it SHALL take effect from the next character commit, with no retroactive space.
17. THE Keyer SHALL timestamp `element` and `long-hold` outputs with the `up` event's time; a commit made by a pause with the moment the letter pause ran out; a commit forced by a long hold with the long hold's `up` time; and a `space` with the moment the word pause ran out.

---

### Requirement 6: Two-Switch Mode

**User Story:** As an operator with two reliable switches, I want one switch for dots and one for dashes, so that I can key without judging press length.

#### Acceptance Criteria

1. THE Keyer SHALL support a two-switch mode in which the switch whose `switchId` equals `dotSwitchId` produces dots and any other switch produces dashes.
2. WHILE two-switch mode is active, THE Keyer SHALL ignore the dot/dash threshold, SHALL still apply the minimum press, AND SHALL treat a press on either switch that lasts at least the long-hold threshold as a long hold.
3. **[Invariant 8: Two-switch equivalence]** FOR ALL texts over the supported alphabet, keying the text in two-switch mode SHALL produce the same `character` and `space` outputs as keying it in one-switch mode with ideal timing.

---

### Requirement 7: Scan Reducer

**User Story:** As an operator using one switch, I want a pure reducer that tracks the highlighted item and responds to next, choose and back, so that every list can be used with the three gestures.

#### Acceptance Criteria

1. THE Scan reducer SHALL be a pure reducer `(state, event) → { state, chosen?, back? }`, where `state` holds the list length and the highlighted index.
2. WHEN a `next` event is received, THE Scan reducer SHALL advance the highlighted index by one.
3. **[Invariant 10: Scan wraps]** WHEN a `next` event is received on the last item, THE Scan reducer SHALL set the highlighted index to zero.
4. **[Invariant 10: Index validity]** FOR ALL list lengths greater than zero and FOR ALL numbers of `next` events, THE highlighted index SHALL stay in [0, listLength − 1].
5. **[Invariant 10: Full rotation]** FOR ALL list lengths n greater than zero, applying n `next` events from index 0 SHALL return the index to 0.
6. WHEN a `choose` event is received, THE Scan reducer SHALL report the highlighted index without changing it.
7. WHEN a `back` event is received, THE Scan reducer SHALL report back and reset the highlighted index to zero.
8. WHEN the list length changes, `updateListLength` SHALL clamp the index to [0, newLength − 1].
9. IF the list length is zero, THEN THE Scan reducer SHALL return a valid state without throwing for any event.

---

### Requirement 8: Public API and Module Boundaries

**User Story:** As a developer building the input and compose layers, I want a small, documented API in `src/engine/index.ts`, so that other code depends only on stable named exports.

#### Acceptance Criteria

1. THE Engine SHALL export its public types, functions and reducers from `src/engine/index.ts` as named exports only.
2. THE Engine SHALL NOT import from `react`, DOM globals or any module outside `src/engine/`.
3. THE Engine SHALL NOT call `Date.now()`, `performance.now()`, `setTimeout` or `setInterval`.
4. THE Engine SHALL NOT call `Math.random()` or use any other source of randomness.
5. WHEN a reducer receives an event, THE Engine SHALL return a new state without mutating the input.
6. THE Engine SHALL export the types `Element`, `PressResult`, `SwitchSource`, `CommandCode`, `DecodeResult`, `TimingConfig`, `EffectiveTiming`, `KeyerEvent`, `KeyerOutput`, `KeyerState`, `KeyerReducerResult`, `AdaptiveState`, `ScanState`, `ScanEvent` and `ScanResult`.
7. THE Engine SHALL export the functions `clampTimingConfig`, `defaultTimingConfig`, `effectiveTiming`, `encode`, `decode`, `normalise`, `classify`, `classifyPress`, `resetAdaptive`, `updateAdaptive`, `initialKeyerState`, `keyerReduce`, `scanReduce` and `updateListLength`, and the constants `SUPPORTED_CHARS` and `MAX_HISTORY`.

---

### Requirement 9: Timing Configuration Defaults and Bounds

**User Story:** As an operator or helper, I want every timing setting to have a default and a valid range, so that the settings screens can offer safe choices and out-of-range values are corrected.

#### Acceptance Criteria

1. THE TimingConfig SHALL define `unitMs` with a default of 240 ms (5 wpm) and a range of 60 to 1200 ms.
2. THE TimingConfig SHALL define `dotDashThresholdUnits` with a default of 2 units, used until the adaptive state is calibrated.
3. THE TimingConfig SHALL define `longHoldThresholdUnits` with a default of 7 units and a range of 4 to 20 units.
4. THE TimingConfig SHALL define `letterPauseUnits` with a default of 4 units and a range of 2 to 12 units.
5. THE TimingConfig SHALL define `wordPauseUnits` with a default of 9 units, a range of 6 to 30 units, or null to turn word pause off.
6. THE TimingConfig SHALL define `minimumPressMs` with a default of 30 ms for keyboard, pointer and gamepad and 250 ms for blink, and a range of 0 to 500 ms.
7. THE Engine SHALL export `clampTimingConfig(config: Partial<TimingConfig>): TimingConfig`, which fills missing fields with defaults and forces every field into its range. Engine functions may assume a clamped config.
8. THE Engine SHALL export `defaultTimingConfig(source: SwitchSource): TimingConfig`, which returns the defaults for that source.

---

### Requirement 10: Property-Based Test Coverage

**User Story:** As a developer maintaining the engine, I want every invariant covered by a fast-check property next to its module, so that regressions are caught across a wide range of inputs.

#### Acceptance Criteria

1. THE test suite SHALL contain `codec.property.test.ts`, `classifier.property.test.ts`, `adaptive.property.test.ts`, `effective-timing.property.test.ts`, `keyer.property.test.ts` and `scan.property.test.ts` next to their modules.
2. THE property tests SHALL check every generated case and SHALL NOT pass a case by returning early when the behaviour under test did not happen.
3. **[Property 1]** THE Codec property tests SHALL verify the round trip of Requirement 2.1.
4. **[Property 2]** THE Codec property tests SHALL verify that all 57 sequences are unique (Requirement 1.3).
5. **[Property 3]** THE Keyer property tests SHALL verify timing tolerance (Requirement 5.11).
6. **[Property 4]** THE Adaptive property tests SHALL verify convergence after exactly the conditions of Requirement 4.3, including the worst case where every dot is 15 percent long and every dash 15 percent short.
7. **[Property 5]** THE Adaptive property tests SHALL verify the bounds of Requirement 4.4.
8. **[Property 6]** THE Keyer property tests SHALL verify totality and sub-minimum suppression (Requirements 5.9 and 5.10).
9. **[Property 7]** THE Classifier property tests SHALL verify one press, one meaning (Requirement 3.2).
10. **[Property 8]** THE Keyer property tests SHALL verify two-switch equivalence (Requirement 6.3).
11. **[Property 9]** THE Keyer property tests SHALL verify single space (Requirement 5.13).
12. **[Property 10]** THE Scan property tests SHALL verify scan wraps (Requirements 7.3 to 7.5).
13. **[Property 11]** THE Keyer property tests SHALL verify adaptation end to end (Requirement 4.13).
14. **[Property 12]** THE Keyer property tests SHALL verify bounce immunity (Requirement 5.15), with adaptation both off and on.
15. **[Property 13]** THE Keyer property tests SHALL verify that every space follows a character (Requirement 5.12), over structured streams containing characters, command codes, unknown sequences, long holds and bounces, and over arbitrary event streams.
16. **[Property 14]** THE Adaptive property tests SHALL verify estimate robustness (Requirement 4.7).
17. WHEN a property test finds a counter-example, THE developer SHALL keep it as an example-based regression test.
18. **[Property 15]** THE effective-timing property tests in `effective-timing.property.test.ts` SHALL verify the pause floor (Requirement 4.14) for any clamped config and any adaptive state, including calibrated states with a unit estimate far below and far above the configured unit.

---

### Requirement 11: Effective Timing

**User Story:** As the keyer and as the UI drawing the hold meter, I want one function that gives the timings actually in force, so that learned timing changes behaviour and every part of the app agrees on it.

#### Acceptance Criteria

1. THE Engine SHALL export `effectiveTiming(config, adaptive)` returning `unitMs`, `dotDashThresholdMs`, `longHoldThresholdMs`, `letterPauseMs`, `wordPauseMs` (or null) and `minimumPressMs`, all in milliseconds.
2. WHEN `adaptive` is null or not calibrated, THE effective timings SHALL come from the config: unit `unitMs`, threshold `dotDashThresholdUnits × unitMs`, and each pause and the long hold as its units times `unitMs`.
3. WHEN `adaptive` is calibrated, THE effective unit SHALL be `adaptive.unitEstimate`, THE dot/dash threshold SHALL be `adaptive.threshold`, AND the long hold, letter pause and word pause SHALL each be their configured units times the larger of `adaptive.unitEstimate` and `config.unitMs` (Farnsworth spacing, Requirement 4.14).
4. THE effective minimum press SHALL always equal `config.minimumPressMs`, because it filters bounce and does not scale with the operator's speed.
5. `effectiveTiming` SHALL be a pure function of its arguments.
