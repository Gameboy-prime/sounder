# Design Document

## Overview

This spec finishes the screens that are still placeholders (`settings`, `learn`, `about`) and
tidies the code style that supports them. It has two parts, built in order.

**Part A (code style)** is repository housekeeping with no runtime code: set Prettier to the
width the code already uses (100), add `format` / `format:check` scripts and a `check` that
includes the format check, add a format-on-save hook, write a short Code style section into
`tech.md`, add a read-only `code-reviewer` agent, raise the Node engine range, make the two
generated data files Prettier-clean, and remove every trace of the ghost operator (a tool that
was never built). Part A finishes, and is recorded in `docs/build-log.md`, before any Part B work.

**Part B (settings and learn)** adds three screens and the routes to them, following
`one-switch.md` throughout. The only gestures are Tap, Hold and Long hold:

- **Settings** — grouped scan lists (Input, Timing, Voice, Sound, Display, Data) for every
  setting, a Number_Editor that steps a value on a ruler, live theme swatches, a text-size
  sample, a timing preview and a vibration setting.
- **About** — a scan list of sections: the story, a three-mark timeline, the medical
  disclaimer, the privacy promise, the licence and credits, and the version.
- **Learn** — Welcome_Choices after the first press, a guided first minute, and six lessons
  that introduce letters by frequency with saved progress.

The design reuses the patterns already proven in Compose and Phrases: the `Session` holds the
page's state, `ComposeSettingsStore` is extended to the full `Settings` object, screen
controllers are plain TypeScript that turn switch events into an immutable snapshot, and the
React screens render that snapshot and forward nothing but presses. Pure logic
(settings migration, the value stepper, the lesson engine, the pulse limiter, the guided-minute
step list) lives in its own modules with property tests. No new runtime dependency is added.

### Design decisions (from the approved requirements)

The requirements document records 22 numbered decisions the user confirmed. This design
implements them without change; the ones that shape the architecture are called out where they
apply. No decision is reopened here.

## Architecture

### Layering

The spec keeps the one-way dependency arrows in `structure.md`
(`engine ← input ← compose ← ui ← app`, with `speech` and `state` as leaf interfaces):

```mermaid
graph LR
  engine --> compose
  engine --> uiset[ui/settings]
  engine --> uilearn[ui/learn]
  compose --> uiset
  compose --> uilearn
  state --> uiset
  state --> uilearn
  speech --> uiset
  input --> uiset
  uiset --> app
  uilearn --> app
  uiabout[ui/about or ui/shared] --> app
```

New pure modules and where they sit:

| Module | Folder | Responsibility |
|---|---|---|
| `Settings` type + `settings-store` (extended) | `src/state` | the full persisted `Settings`, its migration and clamping |
| `learn-progress` store | `src/state` | the persisted `Learn_Progress` under `sounder:v1:learn` |
| `welcome-choice` store | `src/state` | the persisted `Welcome_Choice` under `sounder:v1:welcome` |
| `value-stepper` | `src/ui/settings` | the pure `Step_Set` walk (`Value_Stepper`) |
| `step-sets` | `src/ui/settings` | the finite `Step_Set`s and `Safe_Timing` rule |
| `settings-nav` | `src/ui/settings` | the Settings views as a pure reducer (groups, options, editor, checks) |
| `settings-controller` | `src/ui/settings` | wires the switch, nav, store, session, speaker, sound, haptics |
| `lesson-engine` | `src/engine` or `src/compose` | the pure reducer for the Guide and Lessons |
| `lessons` data | `src/data` | the six lessons' letters and practice words |
| `guide-steps` | `src/ui/learn` or `src/compose` | the fixed Guide_Step list |
| `learn-nav` / `learn-controller` | `src/ui/learn` | wires the switch, the lesson engine, the keyer, progress |
| `haptics` | `src/input` or `src/speech` | the Vibration API behind an interface, with the `Pulse_Limiter` |
| `pulse-limiter` | same as haptics | the pure rate rule |

The `Lesson_Engine` and `Pulse_Limiter` are pure reducers/functions with no clock, DOM, storage
or randomness, the same contract the existing engine modules keep. Timestamps come in as
parameters so tests run on virtual time.

### Screen routing

The App shell keeps its single `screen` value and the real `Switch_Hub` stays owned by the
Alarm_Controller; every screen subscribes to `alarm.screenHub`, exactly as Compose and Phrases
do today. Three placeholder branches in `App.tsx` are replaced by real screens. The More_List
is part of the Compose Action_Menu, not a screen, so a new menu item and a small sub-list
handle it (Decision 1).

```mermaid
graph TD
  welcome[Welcome] -->|first press ends, no choice stored| choices[Welcome_Choices]
  welcome -->|first press ends, choice stored| compose[Compose]
  choices -->|Start talking| compose
  choices -->|Learn Morse first| guide[Guide]
  choices -->|Back / long hold| welcome
  compose -->|menu: More -> Settings| settings[Settings_Screen]
  compose -->|menu: More -> Learn| lessons[Lesson_List]
  compose -->|menu: More -> About| about[About_Screen]
  settings -->|Back / long hold top| compose
  about -->|Back / long hold| compose
  lessons -->|Back / long hold| compose
  lessons -->|First minute| guide
  lessons -->|lesson card| lesson[Lesson]
  lesson -->|long hold / finish| lessons
  guide -->|Start talking| compose
  guide -->|Lessons| lessons
  guide -->|Close / long hold| opener[where it was opened from]
```

The App adds `learn` sub-states. Because a URL router is out of scope, the App holds a small
union for the learn area (`lesson-list`, `guide`, `lesson:{n}`) alongside `screen`, or routes
inside a single `LearnScreen` controller that owns that union. This design keeps one
`LearnScreen` that owns its own view union, so the App's `screen` gains only the three existing
values (`learn`, `settings`, `about`) already present.

### Settings applied at startup and on change

`services.ts` reads the stored `Settings` once and applies them to every subsystem before the
first screen accepts a press (Requirement 10.10): enabled sources, keying mode and keyboard
config to the `Switch_Hub`; timing to the `Session`; voice/rate/pitch to the `Speaker`;
sound mode and volume to the `Sound_Service`; vibration to `Haptics`; theme class and text size
to the document; reduced motion to every screen. A single `applySettings(next)` function,
subscribed to the store, keeps them in step afterwards (Requirement 10.1–10.9). The App applies
the theme class and text-size custom property at the document root inside a layout effect so the
change lands within one animation frame.

### Press classification is shared

Every new screen classifies a finished press with `scanGesture(duration, timing, twoSwitch,
switchId)` and the `Session`'s effective timing for the press's source — the same function and
timing Compose and Phrases already use (Requirement 11.13, 30.6). The Guide and Lessons key
Morse, so they drive the real `keyerReduce` with the session timing, exactly as Compose does,
and read its `character`, `rejected`, `command` and `long-hold` outputs. SOS keyed as one
unbroken sequence surfaces as a `command` output of `cmd:alarm`, which the learn controller
forwards to the same alarm channel Compose uses (Requirements 24.16, 26.13).

## Components and Interfaces

### Part A components

Part A touches configuration and docs, not runtime modules:

- `.prettierrc`: `printWidth: 100`, other options unchanged (Requirement 1.1).
- `package.json`: `format`, `format:check` scripts; `check` runs typecheck, ESLint,
  `format:check` and unit tests; `engines.node` set to `^24 || ^26` (Requirements 1.2, 1.3, 5.1).
- `.prettierignore`: `dist`, `node_modules`, `sounder-kickoff`, `test-results`,
  `playwright-report`, `.kiro` (Requirement 1.4).
- `tools/word-list/build-word-list.mjs`: `renderBlocklist` prints **one word per line** so
  Prettier leaves it unchanged; `word-list.ts` already uses a template literal Prettier ignores
  (Requirements 1.5, 22). Re-running the generator rewrites both files.
- `.kiro/hooks/format-on-save.json`: a `PostFileSave` hook matching `.ts`, `.tsx`, `.css`,
  `.mjs` under `src/`, `tests/`, `tools/`, running `prettier --write` on the single saved file,
  timeout ≤ 15 s (Requirement 2).
- `.kiro/steering/tech.md`: a ≤ 25-line **Code style** section (Requirement 3).
- `.kiro/agents/code-reviewer.json`: a read-only reviewer mirroring `switch-auditor.json`'s
  format, denied the write tool and file-mutating/git shell commands (Requirement 4).
- `.github/workflows/*`: unchanged, because the push token cannot change workflow files; their
  `node-version-file` resolves `engines.node` (`^24 || ^26`) to the newest 26.x (Requirement 5.2).
- Ghost operator removed: `tools/ghost-operator/` deleted; no mention in `README.md` or any
  steering file; `morse-engine.md`'s `fileMatchPattern` keeps `src/engine/**`, `src/input/**`,
  `src/compose/**` (Requirement 6).
- `docs/build-log.md`: one row per finished Part A task (Requirement 7).

### `Settings` store (extended `ComposeSettingsStore`)

The existing `createComposeSettingsStore` is widened from four fields to the full `Settings`
object (Decision 11: same key `sounder:v1:compose-settings`, version raised to 2). It keeps its
shape: a Zustand vanilla store with `persist`, `partialize`, a `migrate` step and a `merge` that
runs everything through a sanitiser. The interface gains typed setters per setting group and
keeps `getSettings()` / `subscribe()`.

```ts
export interface SettingsStore {
  getSettings(): Settings;
  // input
  setEnabledSources(sources: ReadonlySet<SwitchSource>): void;
  setKeyingMode(mode: KeyingMode): void;
  setKeyboardKeys(keys: KeyboardKeys): void;
  // timing (each value already a Step_Set member; the store still clamps)
  setTiming(timing: TimingSettings): void;
  setAdaptiveEnabled(on: boolean): void;
  // voice / sound / display
  setVoiceURI(uri: string | null): void;
  setVoiceRate(rate: number): void;
  setVoicePitch(pitch: number): void;
  setSoundMode(mode: SoundMode): void;
  setVolume(volume: number): void;      // 0..1
  setVibration(on: boolean): void;
  setTheme(theme: Theme | null): void;  // null = empty, follow system
  setTextScale(scale: number): void;    // 1.0..2.0
  setReducedMotion(mode: ReducedMotionSetting): void;
  /** Resets Voice, Sound and Display to defaults; leaves Input and Timing (Decision 12). */
  resetVoiceSoundDisplay(): void;
  subscribe(listener: (settings: Settings) => void): () => void;
  /** "memory-only" when a write failed, so the screen can warn (Requirement 9.8). */
  persistence(): "stored" | "memory-only";
}
```

`sanitiseSettings(value)` is the single gate: it takes any `unknown`, replaces each missing,
malformed or out-of-range field with its default or clamped value, runs all timing through
`clampTimingConfig`, and never throws (Requirements 9.3, 9.6, 9.9). A `migrate(persisted,
version)` wraps it: version 1 values keep sound mode, voice and keying mode, raise a text scale
below 1.0 to 1.0, and take defaults for every new field (Requirement 9.5); a version above 2 is
left in storage untouched and the defaults are used in memory (Requirement 9.7). The store
refuses to import from `src/ui` (checked by the existing `layering.test.ts` pattern,
Requirement 9.11).

### `Session` extension for timing settings

The `Session` already holds per-source `TimingConfig` and adaptive state. This spec adds a way
to set the configured timing for every source at once and to reset adaptive state from the
configuration (Requirements 10.6, 10.7, 16.6, 16.7):

```ts
interface Session {
  // ...existing...
  /** Replace every source's TimingConfig; the config is the same for all sources (Decision 6). */
  setTimingConfig(config: TimingConfig): void;
  /** Reset the adaptive state of every source from the current config (unit change / Reset learned timing). */
  resetAdaptiveAll(): void;
  /** Empty the adaptive state of every source (adaptive turned off, Requirement 16.7). */
  clearAdaptiveAll(): void;
  /** Snapshot of the adaptive state, so a Timing_Check can restore it on Undo (Requirement 14.9). */
  snapshotAdaptive(): ReadonlyMap<SwitchSource, AdaptiveState | null>;
  restoreAdaptive(snapshot: ReadonlyMap<SwitchSource, AdaptiveState | null>): void;
}
```

Minimum-press is a hardware filter per source, but the configured value is one setting applied
to the keyboard, screen key and controller alike (Decision 6); the blink default differs only
until a value is chosen.

### `settings-nav` (pure reducer)

Mirrors `phrases-nav`: a discriminated union of views, a `navReduce(view, gesture, ctx)` that
returns the next view and a list of effects, and view-to-items/title helpers. Views:

```ts
type SettingsView =
  | { kind: "groups"; index }                                   // Input..Data, Back
  | { kind: "group"; group: GroupId; index }                    // the group's rows, Back
  | { kind: "options"; group; row: RowId; index }               // Option_List, Back
  | { kind: "number"; group; row: RowId; pending: StepValue }   // Number_Editor
  | { kind: "key-capture"; row: KeyRowId }                       // waiting for the next key
  | { kind: "switch-check"; proposal: InputProposal }            // timer-free proof
  | { kind: "timing-check"; prev: TimingSnapshot; index }        // Keep new timing / Undo
  | { kind: "confirm"; group: "data"; action: DataActionId; index }; // Cancel first
```

Effects the controller applies: `store-*` (write a setting), `open-number`, `sample-sound`
(highlighting a Sound option plays it, Requirement 18.3), `test-voice`, `session-reset-adaptive`,
`announce`, `rejected`, `leave`. The reducer is pure; the controller performs the writes, sounds
and session changes, so both agree on the resulting view. Every list ends with Back and every
Confirmation_Step starts with Cancel (Requirements 11, 20.2), and every index is clamped with
`updateListLength` so a list that changed underneath can never leave the highlight out of range.

#### Switch_Check and Key_Capture (never lose the switch — Decision 2, 3)

`Switch_Check` applies a proposed input configuration only after the operator makes the
requested presses with it, while the current configuration still works for cancelling
(Requirement 14). Because the `Switch_Hub` can deliver both configurations at once, the
controller, while a check is shown, enables the proposed source/mode/key **in addition to** the
current one and listens for the proof press(es):

- one-switch or new keyboard key: a **Hold** from the proposed switch stores the change
  (Requirement 14.5);
- two-switch: a **Tap** from the dot switch then a **Hold** from the dash switch store
  two-switch mode (Requirement 14.4);
- a **Long hold** from the current configuration cancels and restores (Requirement 14.6).

`Key_Capture` reads the next raw key (the controller adds a one-shot capture listener on the
window), refuses Tab, Escape, Enter and the other switch's key with a one-line reason, and
otherwise opens a Switch_Check for the captured key (Requirements 15.4–15.6, Decision 2). The
source that delivered the choosing press cannot be turned off from that press; its Toggle_Row is
an `Unavailable_Item` with the reason text (Requirement 14.1, Decision 3).

#### Timing_Check (Decision 3)

A change to unit, long hold or minimum press, or Reset learned timing, is confirmed through a
two-item `Timing_Check` ("Keep new timing" highlighted first, then "Undo") whose presses are
classified with the **new** timing (Requirement 14.7). Keep stores the change; Undo (or a long
hold) restores the previous timing values and the previous adaptive snapshot (Requirements
14.8, 14.9). No timer (Requirement 14.10).

### `Number_Editor`, `Value_Stepper`, `Step_Set`s and `Safe_Timing`

`value-stepper.ts` is a pure function over a `Step_Set` (a finite ordered array):

```ts
/** Next value after a Tap: the next member, wrapping after the last; a between-steps
 *  value snaps up to the next member above it (Requirements 12.2, 12.9). */
function stepValue(set: readonly StepValue[], current: StepValue): StepValue;
```

`step-sets.ts` builds each `Step_Set` from the engine ranges so every value survives
`clampTimingConfig` unchanged (Requirement 13.9):

| Setting | Step_Set | Req |
|---|---|---|
| Unit | 1..20 wpm → `1200/wpm` ms, rising wpm | 13.1 |
| Long hold | 4..20 units, step 1 | 13.2 |
| Letter pause | 2..12 units, step 1 | 13.3 |
| Word pause | 6..30 units, step 1, then `Off` | 13.4 |
| Minimum press | 0..500 ms, step 10, minus values breaking `Safe_Timing` for the current unit | 13.5 |
| Text size | 100..200 %, step 10 | 13.6 |
| Voice rate / pitch | 0.5..2.0, step 0.1 | 13.7 |
| Volume | 0..100 %, step 10 | 13.8 |

`Safe_Timing` holds when the minimum press is strictly below the configured dot/dash threshold
in ms (`dotDashThresholdUnits × unitMs`), so at least a Tap remains possible (Decision 4). The
minimum-press `Step_Set` omits unsafe values; when a confirmed **unit** change would break
Safe_Timing for the current minimum press, the store lowers the minimum press to the largest
safe `Step_Set` value and the screen announces it (Requirements 13.10, 13.11).

While the Number_Editor is open the screen classifies presses with the timing in effect when it
opened, and shows the pending value, the range text, the `Value_Ruler` and, for timing rows, the
`Timing_Preview` (a `HoldMeter` zone bar drawn at the pending value) — all without applying the
pending value to the live switch (Requirements 12.5, 12.6, 16.5, Decision 5). The Hold_Meter
zones read "Step", "Confirm", "Cancel" in the editor (Requirement 12.7).

### `settings-controller`

Mirrors `phrases-controller`: injected `hub`, `clock`, `wallClock`, `scheduler`, `speaker`,
`sound`, `settings` store, `session`, `haptics`. It subscribes to the hub, classifies each
release with `scanGesture`, drives `settings-nav`, applies effects (store writes, cue sounds,
session resets, theme/text updates via the store→App subscription), and publishes one immutable
`SettingsSnapshot` for the screen. Every down plays the switch sound and publishes a snapshot in
the same call; frames run only while the switch is down. There is no timer that moves the
highlight (Requirement 11.14).

### `Haptics` and `Pulse_Limiter`

```ts
export interface VibrationApi { vibrate(ms: number): void; }   // the only touch of navigator.vibrate
export interface Haptics {
  pressPulse(now: number): void;      // 10 ms on switch down (Requirement 18.4)
  letterPulse(now: number): void;     // 30 ms on a Committed_Letter (Requirement 18.5)
  setEnabled(on: boolean): void;      // vibration setting
  setAlarmActive(active: boolean): void; // no pulses while the alarm shows (Requirement 18.7)
}
```

`pulse-limiter.ts` is pure: given the start times of pulses already let through and a new
request's timestamp, it returns whether the pulse is allowed, dropping any request when three
have started in the previous 1000 ms (Requirements 18.6, 18.9). `Haptics` keeps a short window of
recent allowed timestamps, takes every timestamp from the injected `Clock`, reaches the browser
only through `VibrationApi`, and sends nothing while disabled or while the alarm is active
(Requirements 18.8, 18.10). Where the device has no Vibration API the Sound group omits the
Vibration row (Requirement 18.2).

### `Lesson_Engine` (pure reducer) and lesson data

`lesson-engine.ts` is a pure reducer with no React, DOM, storage, clock or randomness, total
over any event in any state (Requirement 27.1). It drives both the Guide and the Lessons:

```ts
interface LessonState {
  readonly kind: "guide" | "lesson";
  readonly lesson: number | null;          // 1..6 for a lesson, null for the Guide
  readonly targets: readonly string[];      // the ordered Target_Letters
  readonly position: number;                // index into targets
  readonly finished: boolean;
}
type LessonEvent =
  | { type: "letter"; value: string }       // a Committed_Letter
  | { type: "wrong"; value: string }        // a non-target letter, command or rejected
  | { type: "back" };                        // a Long_Hold
interface LessonResult { state: LessonState; effects: readonly LessonEffect[]; }
```

Advance iff the Committed_Letter equals the current `Target_Letter`; a non-target letter,
command or rejected sequence keeps the position and emits a `relight` + guidance effect
(Requirements 26.6, 26.7, 27.2). The position never decreases except when a finished lesson is
restarted (Requirement 27.4). `back` always yields a `leave`/`save` effect, so every reachable
state has a way out (Requirement 27.3).

`lessons.ts` (in `src/data`) holds each lesson's letters and its two practice words:

| Lesson | New letters | Practice | Target_Letters in order |
|---|---|---|---|
| 1 | E T | `tee`, `et` | E T T E E E T |
| 2 | A O I N | `note`, `nine` | A O I N N O T E N I N E |
| 3 | S H R D | `heard`, `said` | S H R D H E A R D S A I D |
| 4 | L U C M | `come`, `much` | L U C M C O M E M U C H |
| 5 | W F G Y P B | `would`, `about` | W F G Y P B W O U L D A B O U T |
| 6 | V K J X Q Z | `have`, `like` | V K J X Q Z H A V E L I K E |

Each practice word uses only letters from its lesson and earlier lessons and is a word in the
bundled `word-list.ts`, verified by a test that checks membership and letter coverage
(Requirement 26.3). Lesson 1 is the one exception the user confirmed: only one real word exists
over {E, T} (`tee`), so its second practice item is the drilling pair `et`, documented here and
marked in the data as a pair rather than a dictionary word. `lessons.ts` is listed in
`src/data/index.ts` alongside the other bundles.

### `learn-controller` and `LearnScreen`

The learn controller owns a view union (`lesson-list`, `guide`, `lesson`), the `Lesson_Engine`
state, and a `keyerReduce` loop with the session timing (so the Guide and Lessons read real
Morse). It maps keyer outputs to lesson events: a `character` output becomes `letter`/`wrong`
by comparing to the Target_Letter; a `command` of `cmd:alarm` raises the alarm; any other
`command` or `rejected` is a `wrong`; a `long-hold` is `back`. It saves `Learn_Progress` on each
advance and on `back`, speaks "Hi" at the end of the Guide, and publishes a snapshot with the
Target_Letter, its code as circles/bars, the lit Target_Path for the `MorseTree`, and the
Hold_Meter zones "Dot"/"Dash"/"Back" (Requirements 24, 25, 26, 29).

### Welcome_Choices and stores

`WelcomeScreen` is unchanged (Requirement 23.1). The App, on the first press's release, shows
`Welcome_Choices` when no `Welcome_Choice` is stored, otherwise Compose (Requirements 23.3,
23.4, Decision 13). `Welcome_Choices` is a `ScanList` screen (Start talking, Learn Morse first,
Back) reusing the shared `BrassKey`/`HoldMeter`, showing the detected source (Requirement 23.6).
Two tiny persisted stores follow the `offline-note-store` pattern:

- `welcome-choice-store` under `sounder:v1:welcome` (version + migration; a malformed value
  reads as no choice — Requirement 23.11).
- `learn-progress-store` under `sounder:v1:learn` (version + migration; unknown lessons or
  out-of-range positions are dropped; a write failure keeps progress in memory and the
  Lesson_List warns — Requirement 28).

### About_Screen

A `ScanList` of sections (Story, Timeline, Not a medical device, Privacy, Licence and credits,
Version, Back), each tap bringing the next section into view, reusing the shared header, key and
meter (Requirement 22, Decision 16). The version and licence come from `package.json` at build
time (a Vite `define` or import), and the credits from `NOTICE.md`.

### Shared additions

- `useReducedMotion` gains the in-app setting: the App resolves Follow system / On / Off and
  passes the result down, so screens no longer read the media query directly (Requirements 10.4,
  19.7).
- A `Swatch` component shows four chips (background, text, brass, signal) read from each theme's
  token values, the one static use of `--signal` (Requirement 19.3, Decision 20).
- Theme application: the App sets `theme-high-contrast` / `theme-paper` classes (or none for
  Telegraph) on the document root, resolving an empty theme from `prefers-contrast` then
  `prefers-color-scheme` (Requirements 10.2, 10.3, Decision 10).

## Data Models

### `Settings` (version 2, under `sounder:v1:compose-settings`)

```ts
type Theme = "telegraph" | "high-contrast" | "paper";
type ReducedMotionSetting = "system" | "on" | "off";
interface KeyboardKeys { primary: string; dot: string; dash: string; } // event.code values

interface TimingSettings {           // all members are Step_Set values; stored clamped
  unitMs: number;                    // 60..1200
  longHoldThresholdUnits: number;    // 4..20
  letterPauseUnits: number;          // 2..12
  wordPauseUnits: number | null;     // 6..30 or null (Off)
  minimumPressMs: number;            // 0..500, Safe_Timing enforced
}

interface Settings {
  enabledSources: ReadonlySet<SwitchSource>; // serialised as an array
  keyingMode: KeyingMode;                     // one-switch | two-switch
  keyboardKeys: KeyboardKeys;                 // Space / KeyF / KeyJ by default
  timing: TimingSettings;
  adaptiveEnabled: boolean;
  voiceURI: string | null;
  voiceRate: number;                          // 0.5..2.0
  voicePitch: number;                         // 0.5..2.0
  soundMode: SoundMode;                        // tone | sounder | off
  volume: number;                             // 0..1 (shown 0..100 %)
  vibration: boolean;
  theme: Theme | null;                         // null = empty, follow system
  textScale: number;                           // 1.0..2.0
  reducedMotion: ReducedMotionSetting;
}
```

Defaults (Requirement 9.4): keyboard + pointer + gamepad enabled; one-switch; Space/KeyF/KeyJ;
`defaultTimingConfig("keyboard")`; adaptive on; browser default voice; rate 1.0; pitch 1.0; Tone;
volume 1.0; vibration on; theme empty; text size 1.0; reduced motion `system`.

### `Learn_Progress` (under `sounder:v1:learn`)

```ts
interface LearnProgress {
  readonly finished: readonly number[];        // lesson numbers 1..6
  readonly inProgress: { lesson: number; position: number } | null;
}
```

Empty default (Requirement 28.2). Reading sanitises: drop unknown lessons and out-of-range
positions, never throw (Requirements 28.3, 28.5).

### `Welcome_Choice` (under `sounder:v1:welcome`)

```ts
type WelcomeChoice = { chosen: "start" | "learn" } | null; // null = not chosen
```

A malformed stored value reads as `null` (Requirement 23.11).

### Step values

```ts
type StepValue = number | "off"; // "off" only in the word-pause Step_Set
```

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of
a system — essentially, a formal statement about what the system should do. Properties serve as
the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

These cover the pure-logic core of the spec: the settings migration, the value stepper and step
sets, the lesson engine, the pulse limiter, and the three persisted stores. UI rendering, scan
wiring, announcements, theme classes, layout, contrast, routing, screenshots and the Part A
configuration are verified by example, Playwright (switch-only) and axe tests, not by
property-based tests (see Testing Strategy).

### Property 1: Settings migration always yields valid settings

*For all* stored values and all stored versions from 0 to 2, the Settings_Migration returns a
`Settings` object in which every field is a valid member of its type and inside its range (every
timing value unchanged by `clampTimingConfig`), and it never throws.

**Validates: Requirements 9.9, 9.6**

### Property 2: Settings round trip

*For all* valid `Settings`, serialising then reading back and sanitising produces an equal
`Settings` object.

**Validates: Requirements 9.10**

### Property 3: Stepped values stay inside the Step_Set

*For all* Step_Sets, all starting values (members or values between two members) and all numbers
of Taps, the `Value_Stepper` returns a value that is a member of that Step_Set.

**Validates: Requirements 12.10, 12.9**

### Property 4: Stepping wraps

*For all* Step_Sets of length n and all starting members, applying n Taps returns the starting
value.

**Validates: Requirements 12.11**

### Property 5: Timing Step_Set values survive clamping

*For all* members of the unit, long-hold, letter-pause, word-pause and minimum-press Step_Sets,
`clampTimingConfig` leaves the value unchanged.

**Validates: Requirements 13.9**

### Property 6: Produced timing is always safe

*For all* sequences of timing edits made through the Settings (stepping any timing row and
confirming unit changes), the resulting `TimingSettings` meets Safe_Timing: the minimum press is
strictly less than the configured dot/dash threshold in milliseconds.

**Validates: Requirements 13.11, 13.10**

### Property 7: Lesson engine advances exactly on the target letter

*For all* Guide and Lesson states and all Committed_Letters, the `Lesson_Engine` advances the
position by one if and only if the Committed_Letter equals the current Target_Letter, the
position stays between the first letter and the end, and it never decreases except when a
finished lesson is restarted.

**Validates: Requirements 27.2, 27.4**

### Property 8: Lesson engine always offers a way back

*For all* sequences of events applied from an initial Guide or Lesson state, every reachable
state responds to a `back` (Long_Hold) event with a leave-or-save effect, so no reachable state
traps the operator.

**Validates: Requirements 27.3**

### Property 9: Target letters are the lesson letters then the practice words

*For all* six Lessons, the ordered list of Target_Letters equals the Lesson's letters in the
listed order followed by the letters of its two practice words in order.

**Validates: Requirements 27.5**

### Property 10: Pulse limiter never exceeds three per second

*For all* sequences of pulse requests with non-decreasing timestamps, the `Pulse_Limiter` lets
through no more than three pulses within any window of 1000 ms.

**Validates: Requirements 18.9, 18.6**

### Property 11: No haptic pulse while suppressed

*For all* sequences of pulse requests, when vibration is off or the alarm is active, `Haptics`
reaches the Vibration API zero times.

**Validates: Requirements 18.7, 18.8**

### Property 12: Learn_Progress is always valid

*For all* stored values, reading the Learn_Progress returns a valid value (finished lessons are a
subset of 1 to 6, any in-progress position is inside its Lesson) and never throws.

**Validates: Requirements 28.5, 28.3**

### Property 13: Learn_Progress round trip

*For all* valid `LearnProgress` values, serialising then reading back produces an equal value.

**Validates: Requirements 28.6**

### Property 14: Welcome_Choice reads total

*For all* stored values, reading the Welcome_Choice returns either a valid choice or "no choice",
and never throws; a malformed value reads as "no choice".

**Validates: Requirements 23.11**

## Error Handling

- **localStorage write failure (Settings).** The store keeps the `Settings` in memory, reports
  `persistence() === "memory-only"`, and the Settings_Screen shows a persistent line saying
  settings cannot be saved on this device and will be lost when the page closes (Requirement
  9.8). Reads and writes are wrapped so a throw never propagates.
- **localStorage write failure (Learn_Progress).** Progress is kept in memory and the
  Lesson_List shows a persistent "progress cannot be saved on this device" line (Requirement
  28.4), following the `offline-note-store` fallback pattern.
- **Malformed or newer stored data.** `sanitiseSettings` repairs each field; a version newer
  than 2 is left untouched in storage and defaults are used in memory (Requirement 9.7).
  Learn_Progress drops unknown lessons and out-of-range positions (Requirement 28.3); a
  malformed Welcome_Choice reads as no choice (Requirement 23.11). None of these throw.
- **No speech voices.** When `Speaker.isAvailable()` is false the Voice group shows Voice and
  Test voice as Unavailable_Items with the reason and a persistent line (Requirement 17.5); the
  rest of Settings still works.
- **No Vibration API.** The Sound group omits the Vibration row (Requirement 18.2); `Haptics`
  calls nothing.
- **Locking the operator out.** The Switch_Check and Timing_Check guard every change that could
  leave the operator without a working switch or usable timing, with no timer; a long hold on
  the current/old configuration always restores it (Requirement 14). The minimum-press Step_Set
  and the unit-change adjustment keep Safe_Timing so at least a Tap remains (Decision 4).
- **Unmatched switch edges.** Every new screen ignores an "up" whose "down" it did not see
  (for example the press that opened the screen) and treats a mid-press screen change by
  dropping that press's "up" (Requirement 8.6), reusing the controller pattern from Compose and
  Phrases.
- **Keyer totality.** The Guide and Lessons rely on the engine keyer, which is already total
  over any event sequence; a sequence that matches no letter surfaces as `rejected` and becomes
  a "wrong" guidance message, never a wrong letter (Requirements 24.8, 26.7).

## Testing Strategy

Two layers, matching `tech.md`: pure logic has property-based tests next to it
(`*.property.test.ts`), example-based unit tests cover specific behaviour and edge cases
(`*.test.ts`), and Playwright drives whole flows with the switch alone.

### Property-based tests (fast-check, ≥ 100 runs each)

PBT fits here because the migration, stepper, step sets, lesson engine, pulse limiter and store
serialisers are pure functions with clear input/output over large input spaces. Each property in
the section above is implemented by a **single** fast-check test, configured for at least 100
runs, tagged with a comment of the form **Feature: settings-and-learn, Property N: {text}**, and
placed beside its module:

| Property | File |
|---|---|
| 1 migration validity, 2 round trip | `src/state/settings-store.property.test.ts` (extended) |
| 3 stepper membership, 4 wrap | `src/ui/settings/value-stepper.property.test.ts` |
| 5 step values survive clamp, 6 produced timing safe | `src/ui/settings/step-sets.property.test.ts` |
| 7 lesson advancement, 8 way back, 9 target letters | `src/engine/lesson-engine.property.test.ts` (or `src/compose/`) |
| 10 pulse rate, 11 suppressed | `src/input/pulse-limiter.property.test.ts` |
| 12 progress validity, 13 progress round trip | `src/state/learn-progress.property.test.ts` |
| 14 welcome-choice totality | `src/state/welcome-choice.property.test.ts` |

A shrunk counter-example from any failing property is kept as a regression example test
(`tech.md` testing rules). Requirement 31 lists the properties that must exist; this table
satisfies it (31.1 migration, 31.2 stepper, 31.3 lesson engine, 31.4 pulse limiter + Safe_Timing
+ learn-progress round trip, 31.5 file placement).

### Example-based unit tests

- Migration edge cases: a version-1 value, a text scale below 1.0 raised to 1.0, named malformed
  fields replaced one at a time (Requirements 9.5, 9.6).
- `settings-nav` views: each gesture from each view yields the right next view and effects,
  including Option_List apply/return, Toggle_Row flip, Confirmation_Step with Cancel first,
  Switch_Check proof presses and cancel, Timing_Check Keep/Undo, Key_Capture refusals
  (Requirements 11, 12, 14, 15, 20).
- Haptics: `vibrate(10)` on down and `vibrate(30)` on a committed letter when allowed; nothing
  when off or alarm active (Requirements 18.4, 18.5).
- Lesson data: each practice word is in the bundled word list and uses only letters taught so
  far; Lesson 1's `et` is marked a pair (Requirement 26.3).
- Controllers: `settings-controller` and `learn-controller` apply effects to fakes (store,
  session, speaker, sound, haptics) and publish correct snapshots; startup applies stored
  Settings before the first press (Requirement 10.10).
- Component tests (React Testing Library) for the Settings groups, Number_Editor + Value_Ruler,
  Theme Option_List with Swatches, Text size sample, Timing_Preview, About sections, Guide steps
  and Lesson views: they render the snapshot and forward presses only.

### End-to-end and accessibility tests (Playwright, switch-only)

Driven with Space keydown/keyup and the Fake_Clock (Requirement 32.1):

- Change Theme to High contrast through Settings, assert the class applies, reload, assert it
  still applies (32.2).
- Complete the Guide from Welcome_Choices to "You said Hi." and assert "Hi" was spoken through
  the fake `speechSynthesis` (32.3).
- Open About from the More_List and assert the disclaimer and version show (32.4).
- Run axe with the colour-contrast rule on Settings, About, Welcome_Choices and a Lesson in each
  of the three themes, expecting no violations (32.5).
- Screenshots of every new state in three themes at three viewports, followed by a design-language
  review recorded in the Build_Log (Requirement 33).

### Part A verification

`npm run format` once, then `npm run check` (now including `format:check`) and
`npm run test:e2e` pass (Requirements 1.6, 35.1). The generated `word-list.ts` and
`blocklist.ts` pass `prettier --check` unchanged (one word per line for the blocklist). A test
asserts no `tools/ghost-operator` folder and no ghost-operator mention in `README.md` or
steering (Requirement 6). Existing tests are kept, changed only where this spec changes the
behaviour they check, with the change recorded in the Build_Log (Requirement 35.2). No runtime
dependency is added and the initial JavaScript stays under 200 kB gzipped (Requirements 35.3,
35.4); the word list stays its own lazy chunk and lessons data is small.
