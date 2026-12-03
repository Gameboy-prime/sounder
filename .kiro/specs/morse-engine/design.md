# Design Document: Morse Engine

## Overview

The Morse engine is the pure-logic core of Sounder. It lives in `src/engine/` and imports nothing from React, the DOM or any other `src/` folder. Every module is a pure function or reducer. Time is never read from a clock: it arrives in event timestamps, and the caller schedules ticks.

| Module | File | Responsibility |
|---|---|---|
| Types | `types.ts` | Shared types |
| Config | `config.ts` | `defaultTimingConfig(source)`, `clampTimingConfig(config)` |
| Effective timing | `effective-timing.ts` | `effectiveTiming(config, adaptive)`: the timings in force, in ms |
| Codec | `codec.ts` | Morse table, `encode`, `decode`, `normalise` |
| Classifier | `classifier.ts` | `classify`, `classifyPress`: press duration to `PressResult` |
| Adaptive | `adaptive.ts` | Learns the operator's unit and dot/dash threshold |
| Keyer | `keyer.ts` | Reducer over `down`, `up`, `tick` |
| Scan | `scan.ts` | Reducer for `next`, `choose`, `back` |
| Public API | `index.ts` | Named re-exports |

No new runtime dependency is added. fast-check is already a dev dependency and is used only by tests and `test-helpers.ts`.

---

## Architecture

```mermaid
flowchart TD
    CFG["TimingConfig (clamped)"] --> ET[effective-timing.ts]
    AS["AdaptiveState"] --> ET
    ET --> CL[classifier.ts]
    EV["KeyerEvent: down / up / tick"] --> K[keyer.ts]
    ET --> K
    CL --> K
    K --> AD[adaptive.ts]
    AD --> AS
    K --> CO[codec.ts]
    K --> OUT["KeyerOutput[] and next AdaptiveState"]
    SE["ScanEvent"] --> SC[scan.ts] --> SO["ScanResult"]
    ET -. "hold-meter zones" .-> UI["UI (outside this spec)"]
```

Dependencies inside the engine:

- `codec`, `config` and `scan` depend only on `types`.
- `effective-timing` depends on `types`.
- `classifier` depends on `effective-timing`.
- `adaptive` depends on `types`.
- `keyer` depends on `codec`, `classifier`, `adaptive` and `effective-timing`.

The caller (the input layer, outside this spec) owns one `TimingConfig`, one `AdaptiveState` and one `KeyerState` per switch source, and passes the matching set into each call.

---

## Components and Interfaces

### 1. Config (`config.ts`)

```typescript
export function defaultTimingConfig(source: SwitchSource): TimingConfig
export function clampTimingConfig(config: Partial<TimingConfig>): TimingConfig
```

`defaultTimingConfig` returns unit 240 ms, dot/dash threshold 2 units, long hold 7 units, letter pause 4 units, word pause 9 units, and minimum press 30 ms (250 ms for `blink`).

`clampTimingConfig` fills missing fields from the keyboard defaults and clamps each field: `unitMs` to [60, 1200], `longHoldThresholdUnits` to [4, 20], `dotDashThresholdUnits` to (0, `longHoldThresholdUnits`), `letterPauseUnits` to [2, 12], `wordPauseUnits` to [6, 30] or null, and `minimumPressMs` to [0, 500]. Engine functions assume a clamped config.

### 2. Effective timing (`effective-timing.ts`)

```typescript
export interface EffectiveTiming {
  unitMs: number;
  dotDashThresholdMs: number;
  longHoldThresholdMs: number;
  letterPauseMs: number;
  wordPauseMs: number | null;
  minimumPressMs: number;
}

export function effectiveTiming(config: TimingConfig, adaptive: AdaptiveState | null): EffectiveTiming
```

| Field | Not calibrated (or `adaptive` null) | Calibrated |
|---|---|---|
| `unitMs` | `config.unitMs` | `adaptive.unitEstimate` |
| `dotDashThresholdMs` | `dotDashThresholdUnits × config.unitMs` | `adaptive.threshold` |
| `longHoldThresholdMs` | `longHoldThresholdUnits × unitMs` | `longHoldThresholdUnits × max(unitEstimate, config.unitMs)` |
| `letterPauseMs` | `letterPauseUnits × unitMs` | `letterPauseUnits × max(unitEstimate, config.unitMs)` |
| `wordPauseMs` | `wordPauseUnits × unitMs`, or null | `wordPauseUnits × max(unitEstimate, config.unitMs)`, or null |
| `minimumPressMs` | `config.minimumPressMs` | `config.minimumPressMs` |

Design decisions:

- Review found that the adaptive estimate was computed but never read: classification and pause checks used only the static config, so adaptation changed nothing. Every timing decision now goes through this one function, and the UI uses it to draw the hold-meter zones, so the engine and the UI always agree.
- "Calibrated" is an explicit flag on `AdaptiveState`. Comparing `unitEstimate` with `config.unitMs` would misfire when the learned unit happens to equal the configured one.
- The minimum press never scales. It filters switch bounce and tremor, which do not depend on the operator's keying speed.
- The long hold and the pauses scale up with the learned unit, so an operator twice as slow as the configured unit gets pauses twice as long. The configured unit counts remain the operator's limits, as `one-switch.md` requires.
- **Farnsworth spacing (pause floor).** Hands-on review found that scaling the pauses down with a fast operator rushed them: with quick 120 ms dots and about a second of thought between letters, the word pause fell to 9 × 120 = 1080 ms and every letter got a space after it. Morse teachers solve this with Farnsworth spacing: characters at the operator's speed, spaces at a slower, fixed length. So the long hold, letter pause and word pause use `max(unitEstimate, config.unitMs)`: a slower operator still gets longer pauses, and a faster one never gets pauses shorter than the configured values (Requirement 4.14, Property 15). A faster operator who wants shorter pauses lowers the unit or the pause units in Settings. The unit and the dot/dash threshold still follow the estimate in both directions, because they decide how presses are read, not how long the operator may stop to think. The threshold stays below the long hold: it is at most 3 × the effective unit and the long hold is at least 4 × the effective unit.
- With the floor, a long hold, letter pause or word pause can exceed its maximum units counted in the effective unit (for example 20 units × 1200 ms against a learned unit of 60 ms). Property 5 therefore counts those three in units of `max(unitEstimate, config.unitMs)`, where they equal their configured units exactly, and keeps the lower bound in units of the effective unit.

### 3. Codec (`codec.ts`)

A literal table of 57 entries (26 letters, 10 digits, 16 punctuation characters, 5 command codes) builds two maps at module load:

- `FORWARD_TABLE: Map<string, string | CommandCode>` from a `"."`/`"-"` string to its entry.
- `REVERSE_TABLE: Map<string, string>` from a character to its sequence. Command codes are not in it, because they are not text.

| Sequence | `CommandCode` |
|---|---|
| `..--` | `cmd:space` |
| `.-.-` | `cmd:delete-char` |
| `---.` | `cmd:delete-word` |
| `.-.-.` | `cmd:speak` |
| `...---...` | `cmd:alarm` |

```typescript
export const SUPPORTED_CHARS: ReadonlySet<string>          // the 52 characters
export function normalise(text: string): string             // trim, upper-case, drop unsupported, collapse spaces
export function encode(text: string): Element[][]           // one sequence per character, [] for a space
export function decode(sequence: Element[]): DecodeResult   // character | command | no-match; never throws
```

`encode` expects normalised text. A space becomes the word-boundary marker `[]`, so the round trip holds for multi-word text. `decode` returns a discriminated union so callers cannot confuse a character with a command.

### 4. Classifier (`classifier.ts`)

```typescript
export function classifyPress(durationMs: number, timing: EffectiveTiming): PressResult
export function classify(durationMs: number, config: TimingConfig, adaptive?: AdaptiveState | null): PressResult
```

`classifyPress` applies four exclusive, exhaustive branches: below the minimum press is `ignored`, below the dot/dash threshold is `dot`, below the long hold is `dash`, anything else is `long-hold`. `classify` resolves `effectiveTiming` first. The keyer resolves timings once per event and calls `classifyPress`.

### 5. Adaptive (`adaptive.ts`)

```typescript
export const MAX_HISTORY = 20;
export function resetAdaptive(config: TimingConfig): AdaptiveState
export function updateAdaptive(state: AdaptiveState, durationMs: number, config: TimingConfig, enabled: boolean): AdaptiveState
```

`AdaptiveState` holds `history` (the window, in insertion order), `unitEstimate`, `threshold` and `calibrated`. `resetAdaptive` returns an empty, uncalibrated state with the configured unit and threshold.

Update algorithm:

1. If `enabled` is false, return the state unchanged.
2. Append the duration and keep the 20 most recent. The keyer passes only dot and dash presses; ignored presses and long holds never enter the window.
3. If the window holds fewer than 6 presses, keep the estimates.
4. Sort a copy and find the adjacent pair with the largest ratio `sorted[i+1] / sorted[i]`. If that ratio is below 1.5, keep the estimates.
5. Split there into a dot cluster and a dash cluster. If either holds fewer than 3 presses, keep the estimates.
6. If the dash-cluster median is below 1.6 times the dot-cluster median, keep the estimates.
7. Otherwise set `unitEstimate` to the dot-cluster median clamped to [60, 1200], set `threshold` to `√(dotMedian × dashMedian)` bounded to [1.1, 3] × the unit, and set `calibrated` to true.

Design decisions:

- **Clustering raw durations.** Partitioning by the current threshold fails for an operator much faster than the starting unit: every press is labelled a dot and the estimate never moves. Clustering finds the operator's two groups whatever the starting unit.
- **Why the split is always right for a valid operator.** With jitter up to 15 percent, two presses of the same kind differ by a ratio of at most 1.15 / 0.85 ≈ 1.35, which is below the 1.5 split guard. A dash and a dot differ by at least 0.85 × 2.2 / 1.15 ≈ 1.63. So the largest gap is always the one between the clusters, and a window holding only one kind is never split.
- **Medians.** One odd press moves a median by at most one rank, so it cannot swing the estimate (Requirement 4.7, Property 14).
- **No step limit.** The first design capped each change at 25 percent. A property test found that, from a starting unit of 561 ms, a 60 ms operator then needed 13 presses, so the 12-press convergence requirement could not hold. Medians already give the robustness, so the cap was removed and convergence happens on the first accepted split.
- **Ratio guard 1.6, not 1.8.** At D = 2.2 d with 15 percent jitter, the worst-case median ratio is 0.85 × 2.2 / 1.15 ≈ 1.63. A guard of 1.8 rejected exactly the operators the convergence requirement covers. Property 4 fails when the guard is set back to 1.8.
- **Geometric-mean threshold.** A fixed 1.5 × unit ignores the operator's real dot/dash ratio. The geometric mean sits at the same proportional distance from both clusters. For any valid operator it lies above `1.15 d` (because `0.85 d × √2.2 ≈ 1.26 d`) and below `0.85 D` (because `1.15 √(dD) < 0.85 D` whenever `D/d > 1.83`). The [1.1, 3] × unit bound keeps it below the long hold (at least 4 units).

### 6. Keyer (`keyer.ts`)

```typescript
export interface KeyerState {
  readonly phase: "idle" | "down" | "gap";
  readonly sequence: readonly Element[];
  readonly lastUpTime: number;     // last accepted press
  readonly lastDownTime: number;
  readonly spaceArmed: boolean;    // a timing space may follow
  readonly twoSwitch: boolean;
  readonly dotSwitchId: string | null;
}

export interface KeyerReducerResult {
  state: KeyerState;
  outputs: readonly KeyerOutput[];
  adaptive: AdaptiveState | null;
}

export function initialKeyerState(opts?: { twoSwitch?: boolean; dotSwitchId?: string }): KeyerState
export function reduce(state: KeyerState, event: KeyerEvent, config: TimingConfig, adaptive: AdaptiveState | null): KeyerReducerResult
```

`reduce` resolves `effectiveTiming(config, adaptive)` once and dispatches on the event type. Every phase and event pair has an explicit branch. There is no try/catch: totality comes from covering every case, so Property 6 tests the real code paths.

| Phase \ Event | `down` | `up` | `tick` |
|---|---|---|---|
| `idle` | if `spaceArmed`, gap check; start press | ignored (unmatched) | if `spaceArmed`, gap check; else nothing |
| `down` | ignored (repeated down) | classify and handle the press | nothing |
| `gap` | gap check; start press | ignored (unmatched) | gap check |

**Handling a press on `up`:**

- `ignored`: nothing is emitted, and `lastUpTime`, `sequence` and `spaceArmed` stay as they were. The phase returns to `gap` if a sequence is pending or a space is armed, and to `idle` otherwise. A bounce therefore cannot delay a letter commit or change any output (Property 12).
- `long-hold`: if a sequence is pending, it is committed first (stamped with the `up` time). Then `long-hold` is emitted, the phase becomes `idle` and `spaceArmed` is cleared.
- `dot` or `dash`: the element is appended, `element` is emitted with the sequence so far, the duration goes to `updateAdaptive`, `lastUpTime` is set and `spaceArmed` is cleared.
- In two-switch mode, a press that is neither ignored nor a long hold becomes `dot` when `switchId === dotSwitchId` and `dash` otherwise. The minimum press and the long hold still apply on both switches.

**Gap check** (on `tick`, and on `down` before the press starts), with `gap = now − lastUpTime`:

1. If a sequence is pending and `gap ≥ letterPauseMs`, commit it: `character`, `command` or `rejected` (carrying the sequence). The output is stamped `lastUpTime + letterPauseMs`. `spaceArmed` becomes true only for a character, and only while word pause is on.
2. If `spaceArmed`, word pause is on, no sequence is pending and `gap ≥ wordPauseMs`, emit `space` stamped `lastUpTime + wordPauseMs` and clear `spaceArmed`.

**Space logic.** The single `spaceArmed` flag replaces the earlier `messageHasContent` and `spaceEmitted` pair. Review found that, with the pair, a Delete command followed by a pause appended a space, and a Space command followed by a pause produced two spaces. Now only a character commit arms the flag, and a command, a rejected sequence, a long hold or any accepted press clears it. A space is therefore always directly preceded by a character (Property 13). A `down` does not clear the flag, because whether the press is real or a bounce is only known on `up`.

**Word pause off.** While `wordPauseMs` is null nothing arms a space. If word pause is turned back on, the next character commit arms it, so no space is added for an earlier pause.

**Commit timestamps.** Stamping a commit with the moment its pause ran out, instead of the time of the event that noticed it, makes outputs independent of how often the caller ticks and of a bounce that arrives during the pause. Property 12 needs this to hold exactly.

### 7. Scan (`scan.ts`)

```typescript
export function reduce(state: ScanState, event: ScanEvent): ScanResult
export function updateListLength(state: ScanState, newLength: number): ScanState
```

`next` moves to `(index + 1) % listLength` and does nothing on an empty list. `choose` reports `chosen: index`. `back` reports `back: true` and resets the index to 0. `updateListLength` clamps the index into the new list.

### 8. Public API (`index.ts`)

Types: `Element`, `PressResult`, `SwitchSource`, `CommandCode`, `DecodeResult`, `TimingConfig`, `EffectiveTiming`, `KeyerEvent`, `KeyerOutput`, `KeyerState`, `KeyerReducerResult`, `AdaptiveState`, `ScanState`, `ScanEvent`, `ScanResult`.

Values: `clampTimingConfig`, `defaultTimingConfig`, `effectiveTiming`, `encode`, `decode`, `normalise`, `SUPPORTED_CHARS`, `classify`, `classifyPress`, `resetAdaptive`, `updateAdaptive`, `MAX_HISTORY`, `initialKeyerState`, `keyerReduce` (the keyer `reduce`), `scanReduce` (the scan `reduce`), `updateListLength`.

---

## Data Models

| Type | Fields |
|---|---|
| `TimingConfig` | `unitMs`, `dotDashThresholdUnits`, `longHoldThresholdUnits`, `letterPauseUnits`, `wordPauseUnits` (or null), `minimumPressMs` |
| `EffectiveTiming` | `unitMs`, `dotDashThresholdMs`, `longHoldThresholdMs`, `letterPauseMs`, `wordPauseMs` (or null), `minimumPressMs` |
| `AdaptiveState` | `history`, `unitEstimate`, `threshold`, `calibrated` |
| `KeyerState` | `phase`, `sequence`, `lastUpTime`, `lastDownTime`, `spaceArmed`, `twoSwitch`, `dotSwitchId` |
| `KeyerEvent` | `type` (`down`, `up`, `tick`), `timestamp`, optional `switchId` |
| `KeyerOutput` | `element` (value, sequence), `character` (value), `space`, `command` (value), `long-hold`, `rejected` (sequence); each with `timestamp` |
| `DecodeResult` | `character` (value), `command` (value), `no-match` |
| `ScanState` | `listLength`, `index` |
| `ScanResult` | `state`, optional `chosen`, optional `back` |

All state records are plain, serialisable and never mutated.

---

## Correctness Properties

*A property is a statement that must hold for every valid execution. Each one below is a fast-check test in the named file and states the requirement it validates.*

### Property 1: Codec round trip

*For any* text over the supported alphabet, including multi-word text, decoding each sequence from `encode(normalise(text))`, with `[]` read as a space, gives `normalise(text)`.

Test file: `codec.property.test.ts`

**Validates: Requirements 2.1, 1.4**

### Property 2: No collisions

The 57 sequences in the table (52 characters and 5 commands) are pairwise distinct, and no command sequence equals a character sequence.

Test file: `codec.property.test.ts`

**Validates: Requirements 1.3**

### Property 3: Timing tolerance

*For any* multi-word text and *any* unit in [60, 1200] ms, with adaptation off, when every press is within 25 percent of its ideal length and every gap is drawn from anywhere in its tolerance band, the keyer's characters and spaces equal the text and nothing is rejected.

Test file: `keyer.property.test.ts`

**Validates: Requirements 5.11**

### Property 4: Adaptive convergence

*For any* operator with dot `d` in [60, 600] ms and dash `D` in [2.2 d, 4.5 d], jitter up to 15 percent, and *any* starting unit whose long hold exceeds `1.15 D`, once the window holds at least 12 presses with at least 3 of each, the state is calibrated and the threshold lies strictly between `1.15 d` and `0.85 D`. A second test fixes the worst case: every dot at `1.15 d` and every dash at `0.85 × 2.2 d`. No case exits early.

Test file: `adaptive.property.test.ts`

**Validates: Requirements 4.3**

### Property 5: Adaptive bounds

*For any* press history and *any* config (deliberately out of range, then clamped), the unit estimate stays in [60, 1200] ms, each effective timing stays within its configured range in units of the effective unit (with the long hold, letter pause and word pause bounded above in units of `max(unitEstimate, config.unitMs)`, as the pause floor requires), the threshold stays between 0 and the long hold, and the window never exceeds 20 presses.

Test file: `adaptive.property.test.ts`

**Validates: Requirements 4.4, 4.2**

### Property 6: Keyer totality

*For any* event sequence with non-decreasing timestamps, including unmatched ups, repeated downs and zero-length presses, `reduce` never throws and every output is defined. *For any* press shorter than the minimum press, the keyer emits no output.

Test file: `keyer.property.test.ts`

**Validates: Requirements 5.9, 5.10**

### Property 7: One press, one meaning

*For any* duration and *any* valid config, `classify` returns exactly one of the four results, and the one predicted by the boundaries.

Test file: `classifier.property.test.ts`

**Validates: Requirements 3.2**

### Property 8: Two-switch equivalence

*For any* multi-word text and *any* unit, two-switch mode with presses of any length between the minimum press and the long hold produces the same characters and spaces as one-switch mode with ideal timing, and both equal the text.

Test file: `keyer.property.test.ts`

**Validates: Requirements 6.3**

### Property 9: Single space

*For any* event sequence, no space comes before the first character, no two spaces are adjacent, and a stream with no characters has no spaces.

Test file: `keyer.property.test.ts`

**Validates: Requirements 5.13**

### Property 10: Scan wraps

*For any* list length `n > 0` and *any* number of `next` events, the index stays in [0, n − 1]; `n` and `2n` steps from 0 return to 0; an empty list stays at 0.

Test file: `scan.property.test.ts`

**Validates: Requirements 7.3, 7.4, 7.5, 7.9**

### Property 11: Adaptation end to end

*For any* operator (dot `d` in [60, 600] ms, dash `D` in [2.2 d, 4.5 d], jitter up to 15 percent) and *any* starting unit such that `1.15 D` is below the starting long hold, with adaptation on, after a warm-up of at least 12 presses with at least 3 of each, any multi-word text keyed in the operator's rhythm decodes exactly, with no rejected sequence. Gaps between letters and words are scaled to `d` and lengthened to the tolerance band of the configured pause when the pause floor holds that pause at its configured value: between letters `max(5 d, 1.25 × letterPauseUnits × config.unitMs)` to `max(7 d, 0.75 × wordPauseUnits × config.unitMs)`, between words at least `max(11.5 d, 1.25 × wordPauseUnits × config.unitMs)`. Gaps inside a letter stay 0.25 d to 1.25 d.

Test file: `keyer.property.test.ts`

**Validates: Requirements 4.13**

### Property 12: Bounce immunity

*For any* operator, text and minimum press, inserting any number of presses shorter than the minimum press into the gaps of the keyed stream leaves the outputs, including their timestamps, and the final adaptive state unchanged, with adaptation off and on.

Test file: `keyer.property.test.ts`

**Validates: Requirements 5.15**

### Property 13: Space follows character

*For any* stream of characters, command codes, unknown sequences, long holds and bounces with gaps of every length, with word pause on or off and adaptation on or off, and also *for any* arbitrary event stream, every `space` output is immediately preceded by a `character` output.

Test file: `keyer.property.test.ts`

**Validates: Requirements 5.12**

### Property 14: Estimate robustness

*For any* operator and a window of 5 to 9 presses of each kind (fewer than 20 in total), adding one press of any duration changes the estimated unit by at most 25 percent.

Test file: `adaptive.property.test.ts`

**Validates: Requirements 4.7**

### Property 15: Pause floor (Farnsworth spacing)

*For any* clamped config (out-of-range values clamped first, word pause on or off) and *any* adaptive state (null, uncalibrated, or calibrated with any `unitEstimate` in [60, 1200] ms and any valid threshold), `effectiveTiming` returns `longHoldThresholdMs ≥ longHoldThresholdUnits × config.unitMs`, `letterPauseMs ≥ letterPauseUnits × config.unitMs` and, when word pause is on, `wordPauseMs ≥ wordPauseUnits × config.unitMs`. In the same cases the effective unit equals `unitEstimate` when calibrated (so it may be shorter than the configured unit), and the threshold stays below the long hold. Generators put half the calibrated estimates far below the configured unit, where the floor is what holds the pauses.

Test file: `effective-timing.property.test.ts`

**Validates: Requirements 4.14, 11.3**

### Effectiveness checks

Each new property was checked against the bug it guards. With the bug put back, the property fails:

| Bug put back | Fails |
|---|---|
| Ratio guard 1.8 | Property 4 (d = 60, D = 132) |
| Commands arm a timing space | Property 13 and the command regression examples |
| Ignored press resets `lastUpTime` | Property 12 and the bounce regression example |
| `effectiveTiming` ignores the adaptive state | Property 11 |
| Pauses and long hold scale with the learned unit and no floor (the pre-review behaviour) | Property 15 and the Farnsworth regression example |

---

## Error Handling

The engine has no I/O, so the error surface is small. Every public function returns a valid value for every input it is specified for.

| Situation | Handling |
|---|---|
| Unknown sequence | `decode` returns `no-match`; the keyer emits `rejected` with the sequence |
| Unsupported character in `encode` | Skipped; `normalise` removes it first |
| Out-of-range settings | `clampTimingConfig` forces them into range |
| Unmatched `up`, repeated `down` | Ignored; state unchanged |
| Bounce shorter than the minimum press | Ignored; timing and pending state unchanged |
| Not enough presses, or no clear bimodal split | Estimates unchanged; config timings stay in force |
| Word pause off | No timing space is armed or emitted |
| Empty scan list | Index stays 0 |

---

## Testing Strategy

Each module has an example-based `*.test.ts` and a property-based `*.property.test.ts` next to it, including `effective-timing.test.ts` and `effective-timing.property.test.ts`. `test-helpers.ts` holds shared generators for the property tests: operators, jitter streams, warm-up and text keying in an operator's rhythm. Only tests import it.

Property rules:

- No property passes a case by returning early when the behaviour under test did not happen. Preconditions are built into the generators.
- Jitter generators put half their values on the extremes (±15 percent), because worst cases are what the properties must survive.
- Generators that build timestamps check the measured press length (`up − down`), because floating-point rounding can move a press across a threshold.
- Each counter-example found is kept as an example test: the 561 ms starting unit, the worst-case median ratio, the two-switch press measured exactly at the long hold, the space after a command, and the bounce during a letter pause.

| Property | File |
|---|---|
| 1, 2 | `codec.property.test.ts` |
| 4, 5, 14 | `adaptive.property.test.ts` |
| 15 | `effective-timing.property.test.ts` |
| 7 | `classifier.property.test.ts` |
| 3, 6, 8, 9, 11, 12, 13 | `keyer.property.test.ts` |
| 10 | `scan.property.test.ts` |

End-to-end tests that drive the app with switch events are outside this spec, except for the Farnsworth follow-up, which updates the e2e switch helpers whose pauses assumed the old scaled-down pauses (`SAFE_PAUSE` and the `keyLetters` pause argument in `tests/e2e/helpers/switch.ts`) and adds one switch-only regression test for the reported case.
