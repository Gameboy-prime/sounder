# Design Document: Phrases and Alarm

## Overview

This design adds the Phrases_Screen (quick phrases with a switch-only edit path) and the Alarm (SOS or the Alarm menu item raises a full-screen overlay, a loud two-tone sound and one spoken "I need help"). It builds on the code that exists today and names the real modules it changes.

The design makes five structural changes. Everything else is new modules behind them.

1. **Session state moves out of the Compose_Controller.** Today `createComposeController` holds the Composer_State and the per-source timing in local variables, so they die when `ComposeScreen` unmounts. A new `Session` object in `src/compose/session.ts` owns them for the page's lifetime. Each controller reads and writes it. The Keyer state stays local to the Compose_Controller, so a remount starts from an initial Keyer state (Requirement 2.2).
2. **The App owns the Switch_Hub and routes its events.** A new Alarm_Controller (`src/ui/alarm/alarm-controller.ts`) is the only subscriber to the real hub. It feeds the Alarm_Machine and forwards events to the visible screen only while the Alarm is idle. Screens receive a `ScreenHub`, which has the same shape as today's `ComposeHub` plus `onInterrupt`. Its `start` and `stop` do nothing, so the hub keeps running across screen changes.
3. **The phrase rules are pure.** `src/state/phrases.ts` holds the Phrase_Ops and the parser. `src/state/phrases-store.ts` wraps them in a Zustand persist store under `sounder:v1:phrases`. The default list lives in `src/data/default-phrases.ts`.
4. **The alarm rules are pure.** `src/engine/alarm-machine.ts` is a total reducer over timestamped events, like the Keyer and Scan reducers. It holds no timing value. The Effective_Long_Hold arrives with each down event.
5. **Shared switch-screen parts move to `src/ui/shared`.** `BrassKey`, `HoldMeter`, `hold-meter.ts` and `Header` move from `src/ui/compose` with new optional props, and a new `ScanList` component and `scanGesture` function serve the Phrases_Screen and later screens.

No new runtime dependency is added. The alarm sound is a looping AudioBuffer synthesised in code at start-up time, so there are no audio files and no JavaScript timers.

### Prerequisites

Implementation starts after these pending follow-ups are done, because the tests and timings below assume them:

- **morse-engine tasks 23 to 25 (Farnsworth spacing).** The effective long hold, letter pause and word pause are never shorter than configured, and `SAFE_PAUSE` is removed from `tests/e2e/helpers/switch.ts`. The end-to-end tests here wait out pauses with `wait(page, ms)` and the `PRESS` values only.
- **suggestions-and-shorthand tasks 22 to 25.** Finished-word suggestions can appear in the Action_Menu above Space, so the menu tests here reach items with `scanTo` and never by a fixed tap count.
- **compose-screen tasks 14 and 15 (pronoun I).**

### Decisions carried from requirements.md (still open for the user to confirm)

The design follows decisions 1 to 16 in requirements.md as written. The user has not confirmed them yet, so each stays flagged. The design adds these decisions of its own. They are also open:

- **D1. Alarm_Controller location.** It goes in a new folder, `src/ui/alarm/`, rather than `src/app`, because it is plain TypeScript that the overlay component subscribes to, like the Compose_Controller. `structure.md` and the README gain the folder.
- **D2. Alarm_Machine location.** It goes in `src/engine/` because it is a pure, timed state machine like `keyer` and `scan`. It is a new export, so the engine's existing API is unchanged (Requirement 23.7), and it gets a `*.property.test.ts` file as `tech.md` requires for engine modules.
- **D3. Detecting a forced release.** The hub ends a press itself on window blur and tab hide, and its `up` looks like any other `up`. The Alarm_Controller listens for `blur` on the window and `visibilitychange` on the document in the **capture** phase, and sends `cancel-press` to the Alarm_Machine. The hub's own listeners use the bubble phase, so the capture listener runs first and the hub's `up` then finds no live press. `src/input` is not changed.
- **D4. Newer stored version.** When `sounder:v1:phrases` holds a version newer than the app knows, the store uses the Default_Phrases in memory and never writes (Requirement 12.7). Changes made in that session would be lost, so the Phrases_Screen shows the same "cannot be saved" line as Requirement 12.8.
- **D5. Unbuilt screens.** The screen values `learn`, `settings` and `about` have no screens yet. The App renders a small placeholder for them whose switch path is Welcome's: any press goes to Compose. Nothing in this spec navigates to them. The placeholder exists only so that Requirement 13.8 can be tested for every screen value.
- **D6. Long hold acts on release in scan lists.** On the Phrases_Screen, as in the Action_Menu today, tap, hold and long hold are classified when the switch comes up. Only the Alarm stops while the switch is still down (decision 8).

### Research notes

- **Zustand 5 `persist` writes back after a migration.** In the installed `zustand` 5.1 (`node_modules/zustand/esm/middleware.mjs`, lines 561 to 591), hydration calls `migrate` whenever the stored version differs from `version`, in either direction, and then calls `setItem` if a migration ran. A newer stored version would therefore be overwritten. The phrases store wraps localStorage in a guarded storage that refuses writes once it has seen a newer version (D4).
- **Looping a synthesised buffer needs no timers.** `AudioBufferSourceNode` with `loop = true` repeats its buffer until `stop()` is called. The audio thread schedules it on the context's clock ([MDN: AudioBufferSourceNode.loop](https://developer.mozilla.org/en-US/docs/Web/API/AudioBufferSourceNode/loop)). `BaseAudioContext.createBuffer(channels, length, sampleRate)` creates the buffer ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/BaseAudioContext/createBuffer)).
- **Audio context states.** `AudioContext.state` is `suspended`, `running` or `closed`, and Safari also reports `interrupted`. A `statechange` event fires on each change ([MDN: BaseAudioContext.state](https://developer.mozilla.org/en-US/docs/Web/API/BaseAudioContext/state)). Browsers keep a context suspended until a user gesture ([MDN: Autoplay guide](https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Autoplay)). Sounder already calls `ensureRunning()` on every press, so the context is normally running by the time SOS is keyed.
- **`inert`.** The `inert` attribute makes a subtree non-focusable and removes it from the accessibility tree, in current Chrome, Edge, Safari and Firefox ([MDN: HTMLElement.inert](https://developer.mozilla.org/en-US/docs/Web/API/HTMLElement/inert)). React 19 (installed: 19.3) accepts `inert` as a boolean prop.
- **Event order at the target.** For listeners on the event's own target, capture listeners run before bubble listeners in current browsers ([DOM Standard, dispatch](https://dom.spec.whatwg.org/#concept-event-dispatch)). D3 relies on this.
- **Keyboard activation of buttons.** A click that a key press synthesises has `detail === 0`. A pointer click has `detail >= 1` ([MDN: UIEvent.detail](https://developer.mozilla.org/en-US/docs/Web/API/UIEvent/detail)). The Stop_Button uses this to ignore switch keys (Requirement 18.2).
- **Flashing.** WCAG 2.3.1 sets the limit at three flashes in any one-second period ([W3C: Understanding 2.3.1](https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html)). The overlay changes its border band once per second at most, and the stepped Stop_Meter changes at most three times per second.
- **Contrast of `--alarm` as large text.** Telegraph `#D1432F` on `#12100E` is about 4.1:1, Paper `#C0392B` on `#F2E8D5` is about 4.4:1, and High contrast `#FF4444` on `#000000` is about 5.6:1. All pass the 3:1 AA limit for large text. The heading is at least 64 px, well over axe's 24 px large-text size.

## Architecture

### Layering

```mermaid
graph RL
  subgraph engine
    AM[alarm-machine.ts]
    CL[classifier / effectiveTiming / scan / keyer]
  end
  subgraph input
    HUB[createSwitchHub]
  end
  subgraph compose
    SES[session.ts]
    CMP[composer.ts]
  end
  subgraph state
    PH[phrases.ts<br/>Phrase_Ops + parser]
    PS[phrases-store.ts]
  end
  subgraph data
    DP[default-phrases.ts]
  end
  subgraph speech
    SS[sound-service.ts<br/>+ alarm]
    AS[alarm-sound.ts]
    SPK[speaker.ts]
  end
  subgraph ui
    SH[shared: ScanList, scan-gesture,<br/>BrassKey, HoldMeter, Header, screen-hub]
    CC[compose: compose-controller]
    PC[phrases: phrases-nav, phrases-controller,<br/>PhrasesScreen]
    AC[alarm: alarm-controller, stop-meter,<br/>AlarmOverlay]
  end
  subgraph app
    APP[App.tsx]
    SV[services.ts]
  end
  SES --> CL
  CMP --> CL
  PS --> PH --> DP
  SS --> AS
  CC --> SES & CMP & SH
  PC --> SES & CMP & PS & SH & CL
  AC --> AM & CL & SES & SS & SPK
  APP --> CC & PC & AC
  SV --> HUB & SS & SPK & PS & SES
```

Arrows point from the importer to the imported module. `engine` imports nothing. `compose` imports only `engine`. `state` imports `data` (constants only) and its own modules. `ui` uses `speech` and `state` through their interfaces. `src/compose/layering.test.ts` already checks the import rules. It gains rules for `src/ui/alarm`, `src/ui/phrases` and the new engine and state files.

### Event routing

```mermaid
sequenceDiagram
  participant H as Switch_Hub (real)
  participant A as Alarm_Controller
  participant M as Alarm_Machine
  participant S as ScreenHub listeners (Compose or Phrases)
  H->>A: SwitchEvent
  A->>A: track pressDown
  A->>M: reduce(state, down/up + longHoldMs)
  alt state before was idle
    A->>S: forward the event
  else alarm active or draining
    A--xS: consumed
  end
  Note over A,S: On "raised": after the current dispatch returns,<br/>A calls each onInterrupt listener once
```

- The Alarm_Controller subscribes to the real hub once, when the App mounts. It never stops the hub. The page's unload ends it.
- `ScreenHub.subscribe` registers a screen listener. `ScreenHub.start` and `ScreenHub.stop` are no-ops, so the existing Compose_Controller's calls to `hub.start()` and `hub.stop()` keep working without changing the hub's lifecycle.
- A press in flight when the screen changes: the new screen's controller sees an `up` with no `down` and ignores it, as the Compose_Controller already does for the press that leaves Welcome (Requirement 2.3).
- **Interrupts.** When the Alarm is raised, the Alarm_Controller calls each `onInterrupt` listener. If the raise happened inside a hub dispatch (for example SOS committed on a `down`), the call is deferred until that dispatch returns, so no controller is re-entered halfway through its own `onSwitch`. A controller's interrupt handler drops its press without classifying it, stops the sidetone, cancels its frame and, in Compose, resets the Keyer and closes the Action_Menu (Requirements 13.5 and 19.4).

### Screen flow and switch paths

```mermaid
stateDiagram-v2
  [*] --> Welcome
  Welcome --> Compose: any press
  Compose --> ActionMenu: long hold
  ActionMenu --> Compose: long hold / Close
  ActionMenu --> Phrases: choose Phrases
  ActionMenu --> AlarmOverlay: choose Alarm
  Compose --> AlarmOverlay: keyed ...---...
  Phrases --> Compose: long hold / Back
  Phrases --> EditList: choose Edit phrases
  EditList --> Phrases: long hold / Back
  EditList --> PhraseActions: choose a phrase
  EditList --> ConfirmRestore: choose Restore defaults
  PhraseActions --> EditList: long hold / Back
  PhraseActions --> ConfirmDelete: choose Delete
  ConfirmDelete --> PhraseActions: long hold / Cancel
  ConfirmDelete --> EditList: choose Delete
  ConfirmRestore --> EditList: long hold / Cancel / Restore defaults
  AlarmOverlay --> [*]: long hold (held) / Stop alarm
```

The Alarm_Overlay sits above whichever screen was shown and returns to it when stopped. EditList, PhraseActions and the two Confirmation_Steps are views inside the Phrases_Screen, not separate screen values.

### The Alarm_Machine

```mermaid
stateDiagram-v2
  [*] --> idle
  idle --> active: raise / out raised
  active --> active: raise (no output)
  active --> active: down / press = live(downAt, longHoldMs)
  active --> active: up or cancel-press before long hold / press = none
  active --> draining: tick with live press held >= longHoldMs / out stopped
  active --> idle: up of live press held >= longHoldMs / out stopped
  active --> idle: stop-button with no press / out stopped
  active --> draining: stop-button with a press down / out stopped
  draining --> idle: up / out up-consumed
  draining --> idle: cancel-press
  draining --> active: raise / press = pre-alarm, out raised
```

A press that was down when the Alarm was raised is `pre-alarm`. Its `up` returns the press to `none` and nothing else, however long it lasted (Requirement 17.4).

## Components and Interfaces

### 1. Session (`src/compose/session.ts`, new)

Holds the Session_State for the page's lifetime. Plain TypeScript, imports only `src/engine` and `src/compose/types`.

```ts
export interface SourceTiming {
  readonly config: TimingConfig;
  readonly adaptive: AdaptiveState | null;
}

export interface Session {
  getComposer(): ComposerState;
  setComposer(next: ComposerState): void;
  /** Creates the default TimingConfig and adaptive state for a source on first use. */
  timing(source: SwitchSource): SourceTiming;
  setAdaptive(source: SwitchSource, adaptive: AdaptiveState | null): void;
  /** effectiveTiming(config, adaptive) for the source. */
  effective(source: SwitchSource): EffectiveTiming;
  subscribe(listener: () => void): () => void;
}

export function createSession(initial?: ComposerState): Session;
```

`SwitchSource` is a type-only import from `src/input`. `compose` may import `input` under the layering rules.

**Compose_Controller changes.** `ComposeControllerDeps` gains `session: Session`. The local `composer` variable is read from `session.getComposer()` when the controller is created and written back with `session.setComposer` in `applyToComposer`. The local `sources` map and `sourceState` are replaced by `session.timing(source)` and `session.setAdaptive(...)` in `runKeyer`. The Keyer, the menu state and the press stay local, so each new controller starts with an initial Keyer state, no pending sequence, no armed space and the menu closed (Requirement 2.2). The existing Compose tests build a session in `createRig`, so they keep their behaviour.

### 2. Composer: logging a phrase (`src/compose/composer.ts`, `types.ts`)

A new input type:

```ts
export type LogPhrase = { readonly type: "log-phrase"; readonly text: string; readonly timestamp: number };
export type ComposerInput = KeyerOutput | MenuCommand | AcceptSuggestion | LogPhrase;
```

`composerReduce(state, { type: "log-phrase", text, timestamp }, spokenAt)` appends `{ text: text.trim(), timestamp, spokenAt }` to the log and returns the event `{ type: "phrase-spoken", text }`. It leaves `message` and `tape` unchanged. Empty text after trimming returns the state unchanged with no event. `phrase-spoken` is a new `ComposerEvent` variant. It differs from `spoken` so that no handler teaches the Learned_Vocabulary from it (Requirement 5.6). The Compose_Controller's `handleComposerEvents` ignores it.

### 3. Default phrases (`src/data/default-phrases.ts`, new)

```ts
export const DEFAULT_PHRASES: readonly string[] = [
  "Yes", "No", "Thank you", "I need help", "I am in pain",
  "I am thirsty", "I need the bathroom", "Please wait", "I love you",
];
```

These are our own strings, so nothing is added to `NOTICE.md`.

### 4. Phrase_Ops and parser (`src/state/phrases.ts`, new)

Pure functions. No React, DOM, storage, clock or randomness (Requirement 11.1).

```ts
export const PHRASE_MAX_LENGTH = 120;
export const PHRASE_LIST_MAX = 30;
export const PHRASES_KEY = "sounder:v1:phrases";
export const PHRASES_VERSION = 1;

export type PhraseList = readonly string[];
export type AddRejection = "empty" | "duplicate" | "too-long" | "full";
export type AddResult =
  | { readonly ok: true; readonly list: PhraseList; readonly index: number }
  | { readonly ok: false; readonly list: PhraseList; readonly reason: AddRejection };

/** Trim, then collapse each run of whitespace to one space. */
export function normalisePhrase(text: string): string;
/** normalisePhrase, then lower case. */
export function phraseKey(text: string): string;
/** The first reason that applies, in the order empty, duplicate, too-long, full; or null. */
export function addRejection(list: PhraseList, text: string): AddRejection | null;
export function addPhrase(list: PhraseList, text: string): AddResult;
/** Swaps position i with i - 1 (0-based). i <= 0 or out of range: the same list. */
export function movePhraseUp(list: PhraseList, index: number): PhraseList;
/** Removes position i. Out of range: the same list. */
export function deletePhrase(list: PhraseList, index: number): PhraseList;
export function restoreDefaultPhrases(): PhraseList;

/** The persisted shape. */
export interface PhrasesData { readonly phrases: readonly string[] }
export function serialisePhrases(list: PhraseList): PhrasesData;
/** Total: any value gives a valid PhraseList. Never throws. */
export function parsePhrases(value: unknown): PhraseList;
/** Runs the migration steps from `version` to PHRASES_VERSION, then parsePhrases. */
export function migratePhrases(persisted: unknown, version: number): PhraseList;
```

Notes:

- Positions are 0-based in code. The requirements' "position i greater than 1" is index `i > 0`.
- `addRejection` checks the trimmed text for `empty`, the Phrase_Key for `duplicate`, the normalised length for `too-long`, and the list length for `full`, in that order (Requirement 6.8). `addPhrase` uses it, so the screen's reason and the operation can never disagree.
- `parsePhrases`: a non-object, or an object whose `phrases` is not an array, gives the Default_Phrases (Requirement 12.6). An array keeps, in order, each entry that is a string, non-empty after normalising, at most 120 characters after normalising, and whose Phrase_Key has not been seen. It then keeps the first 30 (Requirement 12.5). An empty array gives an empty list (Requirement 12.4). Entries are stored normalised.
- `migratePhrases`: version 1 is the first shape, so any version below 1 goes straight to `parsePhrases`. A later shape change adds its step here, before parsing. The store never calls it with a newer version (D4).
- Every function that does not change the list returns the same array object it was given, so callers can compare by identity.

### 5. Phrases_Store (`src/state/phrases-store.ts`, new)

Follows `vocabulary-store.ts`: Zustand vanilla store with `persist`, an injectable `Storage`, and a safe wrapper.

```ts
export type PhrasesPersistence = "saved" | "memory-only";

export interface PhrasesStore {
  getPhrases(): PhraseList;
  add(text: string): AddResult;
  moveUp(index: number): void;
  remove(index: number): void;
  restoreDefaults(): void;
  /** "memory-only" after any failed write, after a newer stored version, or with no storage. */
  persistence(): PhrasesPersistence;
  subscribe(listener: () => void): () => void;
}

export function createPhrasesStore(storage?: Storage | null): PhrasesStore;
```

- **Storage wrapper.** `guardedStorage(storage)` returns a `StateStorage` that:
  - on `getItem`, reads the raw string. When it parses as JSON with a numeric `version` greater than `PHRASES_VERSION`, it sets `frozen = true` and returns `null`, so the store starts with its initial state, the Default_Phrases (Requirement 12.7). When `getItem` throws, it returns `null`.
  - on `setItem`, does nothing while `frozen`. Otherwise it writes and, if the write throws, sets `writeFailed = true` (Requirement 12.8).
- **persist options.** `name: PHRASES_KEY`, `version: PHRASES_VERSION`, `partialize: (s) => serialisePhrases(s.phrases)`, `migrate: (p, v) => ({ phrases: migratePhrases(p, v) })`, `merge: (p) => ({ phrases: parsePhrases(p) })`. With no stored value, the initial state is the Default_Phrases (Requirement 12.3).
- Every mutating method applies the matching Phrase_Op to the current list and calls `setState` only when the result is a different object. `persist` then writes the new list (Requirement 12.2).
- `persistence()` is `"memory-only"` when `storage` is null, `frozen` is set or `writeFailed` is set. The store notifies its listeners when this value changes.
- The store imports nothing from `src/ui` (Requirement 12.11). `src/state/index.ts` exports the store and the Phrase_Ops.

### 6. Alarm_Machine (`src/engine/alarm-machine.ts`, new)

```ts
export type AlarmPress =
  | { readonly kind: "none" }
  | { readonly kind: "pre-alarm" }
  | { readonly kind: "live"; readonly downAt: number; readonly longHoldMs: number };

export type AlarmState =
  | { readonly kind: "idle" }
  | { readonly kind: "active"; readonly press: AlarmPress }
  | { readonly kind: "draining" };

export type AlarmEvent =
  | { readonly type: "raise"; readonly timestamp: number; readonly pressInProgress: boolean }
  | { readonly type: "down"; readonly timestamp: number; readonly longHoldMs: number }
  | { readonly type: "up"; readonly timestamp: number }
  | { readonly type: "tick"; readonly timestamp: number }
  | { readonly type: "cancel-press"; readonly timestamp: number }
  | { readonly type: "stop-button"; readonly timestamp: number };

export type AlarmOutput =
  | { readonly type: "raised" }
  | { readonly type: "stopped"; readonly by: "long-hold" | "stop-button" }
  | { readonly type: "up-consumed" };

export interface AlarmResult {
  readonly state: AlarmState;
  readonly outputs: readonly AlarmOutput[];
  /** True when the event is a switch event (down, up, cancel-press) that must not reach a screen. */
  readonly consumed: boolean;
}

export const initialAlarmState: AlarmState;
export function alarmReduce(state: AlarmState, event: AlarmEvent): AlarmResult;
/** Milliseconds the live press has been held at `now`, or null when no live press. */
export function alarmHoldElapsed(state: AlarmState, now: number): number | null;
```

Transition rules (the state diagram above, in full):

| State | Event | Next state | Outputs | consumed |
|---|---|---|---|---|
| idle | raise(p) | active, press = p ? pre-alarm : none | raised | – |
| idle | down, up, cancel-press | idle | none | false |
| idle | tick, stop-button | idle | none | – |
| active | raise | unchanged | none | – |
| active, press none | down(t, L) | active, live(t, L) if L is finite and > 0, else none | none | true |
| active, press live or pre-alarm | down | unchanged | none | true |
| active, press live | tick(t), t − downAt ≥ L | draining | stopped(long-hold) | – |
| active, press live | tick(t), t − downAt < L | unchanged | none | – |
| active, press live | up(t), t − downAt ≥ L | idle | stopped(long-hold) | true |
| active, press live | up(t), t − downAt < L | active, none | none | true |
| active, press pre-alarm or none | up | active, none | none | true |
| active | cancel-press | active, none | none | true |
| active, press none | stop-button | idle | stopped(stop-button) | – |
| active, press live or pre-alarm | stop-button | draining | stopped(stop-button) | – |
| draining | up | idle | up-consumed | true |
| draining | cancel-press | idle | none | true |
| draining | down | draining | none | true |
| draining | raise | active, pre-alarm | raised | – |
| draining | tick, stop-button | draining | none | – |

- The `up` row for a live press handles a missed frame: if no tick arrived between the press reaching L and the release, the release itself stops the Alarm, and that `up` is consumed because the machine has just stopped (Requirement 17.5).
- A non-finite or non-positive `longHoldMs` can never come from `effectiveTiming`. The machine stays total by treating that press as not live. The Stop_Button still works.
- Timestamps may be equal or out of order. A negative elapsed time is below L, so it never stops the Alarm.
- `engine/index.ts` exports the types and functions. Nothing else in the engine changes.

### 7. Alarm sound (`src/speech/alarm-sound.ts`, new; `sound-service.ts`, `types.ts`)

**Pattern.** A high tone of 960 Hz for 500 ms, then a low tone of 720 Hz for 500 ms, so the cycle is 1000 ms. The low tone is 240 Hz lower (Requirement 15.2). The waveform is a sine with a 6 ms linear fade in and fade out at the start and end of each tone, so every tone change, the loop seam, the start and the stop are ramped (Requirement 15.4).

```ts
export const ALARM_HIGH_HZ = 960;
export const ALARM_LOW_HZ = 720;
export const ALARM_TONE_SECONDS = 0.5;
export const ALARM_RAMP_SECONDS = 0.006;
export const ALARM_GAIN = 1.0;
export const ALARM_STOP_SECONDS = 0.01;

/** One cycle as samples in [-1, 1]. Pure. */
export function renderAlarmCycle(sampleRate: number): Float32Array;
```

**`AudioContextLike` gains optional members**, so existing fakes keep compiling:

```ts
readonly sampleRate?: number;
createBuffer?(channels: number, length: number, sampleRate: number): AudioBufferLike;
createBufferSource?(): BufferSourceLike;
addEventListener?(type: "statechange", listener: () => void): void;
```

`AudioBufferLike` has `getChannelData(0)` or `copyToChannel`. `BufferSourceLike` has `buffer`, `loop`, `connect`, `start(time)` and `stop(time)`.

**`SoundService` gains:**

```ts
export type AlarmSoundStatus = "playing" | "blocked" | "unavailable";

startAlarm(): void;
stopAlarm(): void;
alarmStatus(): AlarmSoundStatus | null;   // null while no Alarm is sounding
subscribeAlarmStatus(listener: (status: AlarmSoundStatus | null) => void): () => void;
```

- `startAlarm()` (Requirements 15.1, 15.6, 20.1): sets `alarmOn = true`, calls `stopSidetone()`, then `getContext()` and the same resume as `ensureRunning()`. With no context, or a context without `createBuffer` or `createBufferSource`, the status is `unavailable`. Otherwise it renders one cycle once (cached per sample rate), creates a looping buffer source and a gain node, sets the gain to 0 at `currentTime` and ramps it to `ALARM_GAIN` over `ALARM_RAMP_SECONDS`, and starts the source at `currentTime`. The status is `playing` when `ctx.state === "running"` and `blocked` otherwise. The status is recomputed on the context's `statechange` event and when the `resume()` promise settles. Neither is a timer (Requirement 15.8). Calling `startAlarm()` again while `alarmOn` does nothing.
- `stopAlarm()` (Requirement 19.1): cancels scheduled gain values, ramps the gain to 0 over `ALARM_STOP_SECONDS` (10 ms) and stops the source at `currentTime + 0.02`, which is within 50 ms. It sets `alarmOn = false` and the status to `null`.
- `setMode` does not touch the alarm, and the alarm gain is the same in every Sound_Mode, including `off` (Requirement 15.3).
- While `alarmOn`, `startSidetone`, `playSounderDown`, `playSounderUp` and the four cues return at once (Requirement 15.7).
- The unused `AudioInterface` stub in `src/speech/types.ts` is removed, so there is one alarm API.

**Fake.** `createFakeSound()` in `src/ui/compose/test-helpers.ts` moves to `src/speech/test-helpers.ts` (re-exported from the old path) and records `startAlarm` and `stopAlarm`, with `setAlarmStatus(status)` for tests. `src/speech/sound-service.test.ts` gains a fake context with `createBuffer`, `createBufferSource`, a settable `state` and a `statechange` trigger (Requirement 24.4).

### 8. ScreenHub (`src/ui/shared/screen-hub.ts`, new)

```ts
export interface ScreenHub extends ComposeHub {
  /** Called when the Alarm takes the switch away mid-press. */
  onInterrupt(listener: () => void): () => void;
}
```

`ComposeHub` moves to this file and is re-exported from `compose-controller.ts`. `ComposeControllerDeps.hub` becomes `ComposeHub & Partial<Pick<ScreenHub, "onInterrupt">>`, so the existing `createFakeHub()` still fits. When `onInterrupt` exists, the Compose_Controller subscribes in `start()`. Its handler sets `press = null`, calls `stopSidetone()`, resets the Keyer, closes the menu without an announcement, cancels the frame and emits.

### 9. Alarm_Controller (`src/ui/alarm/alarm-controller.ts`, new)

Plain TypeScript. It routes switch events, runs the Alarm_Machine on virtual time and starts and stops the side effects once per change.

```ts
export interface AlarmControllerDeps {
  hub: Pick<SwitchHub, "subscribe" | "setSwitchingMode" | "getFirstSource">;
  windowTarget: EventTarget_;      // capture-phase "blur"
  documentTarget: DocumentTarget;  // capture-phase "visibilitychange"
  clock: Clock;
  scheduler: Scheduler;
  sound: SoundService;
  speaker: Speaker;
  session: Session;
}

export interface AlarmSnapshot {
  readonly active: boolean;        // true while active (not idle or draining)
  readonly raiseId: number;        // increments on each raise
  readonly holdElapsedMs: number | null;
  readonly longHoldMs: number | null;
  readonly soundStatus: AlarmSoundStatus | null;
  readonly speechUnavailable: boolean;   // captured at raise time
  readonly stoppedAnnouncement: Announcement;   // "Alarm stopped"
}

export interface AlarmController {
  readonly screenHub: ScreenHub;
  raise(): void;
  stopFromButton(): void;
  /** The overlay calls this after it has rendered raise `raiseId`. */
  overlayShown(raiseId: number): void;
  getSnapshot(): AlarmSnapshot;
  subscribe(listener: () => void): () => void;
  start(): void;   // subscribes to the hub and the two capture listeners
  stop(): void;
}
```

Behaviour:

- **Routing.** On each hub event it updates `pressDown`, builds the machine event (a `down` carries `session.effective(event.source).longHoldThresholdMs`, so two-switch long holds on either switch work the same way, Requirement 17.9) and reduces. If the state before was `idle`, it forwards the event to the screen listeners. Otherwise the event is consumed (Requirements 17.1, 17.5, 18.3).
- **Raise** (`raise()`, Requirement 13.9): reduces `raise` with `pressInProgress = pressDown`. On the `raised` output it calls `sound.startAlarm()`, records `speechUnavailable = !speaker.isAvailable()`, increments `raiseId`, schedules interrupts (deferred while dispatching), and emits. A second raise while active produces no output, so nothing repeats (Requirement 13.7).
- **Speech once** (Requirement 16.1): `overlayShown(id)` calls `speaker.speak("I need help")` when `id === raiseId`, nothing has been spoken for this raise, and the speaker is available. No other call to `speak` is made while active (Requirement 16.2). The text never reaches the Composer (Requirement 16.4).
- **On `down` during the Alarm**: `sound.ensureRunning()` (Requirement 17.11). No sidetone or click plays, because the Sound_Service is in alarm mode.
- **Frames** (Requirement 17.8): while the machine holds a live press, it requests one frame at a time from the injected Scheduler. Each frame reduces `tick` with `clock.now()` and emits, so the Stop_Meter moves. No frame is requested otherwise.
- **Stop** (`stopped` output): `sound.stopAlarm()`, `speaker.cancel()` (Requirement 16.3), and an announcement "Alarm stopped" with a new id (Requirement 19.5). There is no timer anywhere that stops the Alarm (Requirement 19.6).
- **Forced release** (D3, Requirement 17.12): capture-phase `blur` on the window, and `visibilitychange` to `hidden` on the document, reduce `cancel-press`.
- **Adaptive state** (Requirement 17.6): the controller reads the session's effective timing and never writes adaptive state.
- **Unavailable status** (Requirements 20.2 to 20.4): it subscribes to `sound.subscribeAlarmStatus` and emits on change.

### 10. Stop_Meter geometry (`src/ui/alarm/stop-meter.ts`, new)

```ts
export interface StopMeterReading { readonly fraction: number; readonly step: number | null }
/** Continuous fill, or with reduced motion a stepped fill. Pure. */
export function stopMeterReading(elapsedMs: number, longHoldMs: number, reducedMotion: boolean): StopMeterReading;
export function stopMeterSteps(longHoldMs: number): number;
```

- Continuous: `fraction = clamp(elapsed / longHold, 0, 1)`.
- Stepped (Requirement 21.3): `steps = clamp(floor(longHoldMs / 340), 1, 4)` and `fraction = floor(fraction × steps) / steps`. Steps are at least 340 ms apart, so the stepped meter changes at most three times per second (Requirement 21.1). At the default long hold of 1,680 ms it shows quarters.

### 11. AlarmOverlay (`src/ui/alarm/AlarmOverlay.tsx`, `alarm.css`, new)

```tsx
<div className="alarm-overlay" role="alertdialog" aria-modal="true"
     aria-labelledby="alarm-heading" aria-describedby="alarm-instruction"
     tabIndex={-1} ref={dialogRef}>
  <div className="alarm-overlay__bar">
    <button type="button" className="alarm-overlay__stop" onClick={onClick} onKeyDown={onKeyDown}>
      Stop alarm
    </button>
  </div>
  <div className="alarm-overlay__body" {...switchTargetProps()}>
    <h2 id="alarm-heading" className="alarm-overlay__heading">Help needed</h2>
    <p id="alarm-instruction">To stop the alarm, long hold the switch or press Stop alarm.</p>
    <p role="alert" className="sr-only">Help needed. The alarm is sounding.</p>
    {status lines}
    <StopMeter .../>   {/* "Keep holding to stop" while a live press is down */}
  </div>
</div>
```

- **Layering** (Requirements 13.8, 14.1): `position: fixed; inset: 0; z-index` above every screen layer, background `var(--color-ink)`.
- **Type** (Requirements 14.2, 14.3): the heading is Atkinson Hyperlegible 700 at `clamp(64px, 14vw, 160px)`, which is at least 120 px from a 857 px wide viewport. It has `overflow-wrap: normal` and no `white-space: nowrap`, so it breaks between "Help" and "needed" at 360 px and never truncates. The heading uses `--color-alarm` and the instruction line uses `--color-paper` (Requirements 14.4, 14.9).
- **Stop_Button** (Requirements 14.5, 18): at least 48 × 48 px, `--color-brass` background with `--color-ink` text, at the top in its own bar outside the switch-target body, so a touch on it is never a switch press. `onClick` stops the Alarm only when `event.detail > 0`, which means a pointer click. `onKeyDown` stops it on `Enter`, with `preventDefault`. Space, `KeyF` and `KeyJ` never activate it: the keyboard source already calls `preventDefault` on switch keys, and the `detail` check covers a click that a key synthesises.
- **Switch target** (Requirement 17.10): the body fills the rest of the overlay and carries `switchTargetProps()`.
- **Modal** (Requirements 14.6, 14.7): the App sets `inert` on the screen container while `active`. In a layout effect on mount, the overlay records `document.activeElement` and focuses the dialog element (not the button, so Space on a focused button can never stop it). On unmount it restores focus to the recorded element if it is still in the document, otherwise to `document.body`. After that first render it calls `controller.overlayShown(raiseId)`.
- **Announcements** (decision 11): the `role="alert"` paragraph is rendered once per raise and announced assertively. "Alarm stopped" goes to the App's polite Live_Region, which sits outside both the inert container and the overlay, so it is still present after the overlay goes.
- **Status lines** (Requirement 20): `unavailable` gives "This device cannot play the alarm sound. Show this screen to someone nearby." `blocked` gives "The alarm sound is not playing yet. Tap the switch once to start it." `playing` or `null` shows neither. `speechUnavailable` adds "This device cannot speak aloud." The heading, instruction and button never depend on these.
- **Motion** (Requirement 21): without Reduced_Motion, a 12 px inset border band in `--color-alarm` runs `animation: alarm-band 2s steps(1, end) infinite`, switching opacity between 1 and 0.35 once per second. The background never changes. With Reduced_Motion (`useReducedMotion()` or the `.reduced-motion` class), no animation, no glow, and the Stop_Meter uses the stepped reading.

### 12. Shared switch-screen parts (`src/ui/shared/`)

**Moved with small additions** (imports in `src/ui/compose` and their tests are updated; behaviour in Compose is unchanged):

| File | From | Addition |
|---|---|---|
| `BrassKey.tsx` | `ui/compose` | optional `hint` prop. Default "Tap dot · Hold dash · Long hold menu" |
| `HoldMeter.tsx`, `hold-meter.ts` | `ui/compose` | optional `zoneNames` prop. Default Dot, Dash, Menu |
| `Header.tsx`, `source-label.ts`, `speed.ts` | `ui/compose` | optional `title` prop for the screen-reader `h1`. Default "Compose" |

Moving them is justified because two screens now use them and `structure.md` reserves `ui/shared` for shared components. Copying them would let the key and meter drift apart between screens.

**`scan-gesture.ts` (new).**

```ts
export type ScanGesture = "next" | "choose" | "back" | "ignored";
export function scanGesture(durationMs: number, timing: EffectiveTiming,
  twoSwitch: boolean, switchId: SwitchId): ScanGesture;
```

It returns `back` for `long-hold` and `ignored` for `ignored`, whatever the switch. Otherwise, in two-switch mode the `dot` switch gives `next` and the `dash` switch gives `choose`, and in one-switch mode `dot` gives `next` and `dash` gives `choose`. This is the rule in `handleMenuPress` today, made reusable. The Compose_Controller keeps its inline version in this spec to avoid an unrequested refactor.

**`ScanList.tsx`, `scan-list.css` (new).** This is a separate component from `ActionMenu`. `ActionMenu` is an overlay with a scrim, command hints and a dense layout tuned to fit 360 × 640 with suggestion items, and its tests cover that. Requirement 1.4 also asks that it stay unchanged. The Phrases_Screen needs an in-page list with large wrapped text and Unavailable_Items. Both use the same Scan_Highlight values (4 px `--color-brass` border, `scale(1.02)`, pointer mark "▶"), declared once in `scan-list.css` as `.scan-item.is-highlighted`.

```ts
export interface ScanItemView {
  readonly id: string;
  readonly label: string;
  readonly kind: "phrase" | "action" | "back" | "confirm" | "cancel";
  /** Reason text when the item is an Unavailable_Item. */
  readonly unavailable?: string;
}
interface ScanListProps {
  readonly titleId: string;
  readonly items: readonly ScanItemView[];
  readonly index: number;
  readonly reducedMotion: boolean;
}
```

- It renders `<ul role="listbox" aria-labelledby={titleId}>` with `<li role="option" aria-selected data-testid="scan-item" data-highlighted>`. Each item has the pointer mark, the label, and for an Unavailable_Item a visible "Unavailable: {reason}" line (Requirements 6.10 and 3.5).
- After the highlighted index changes, a layout effect calls `scrollIntoView({ block: "nearest", behavior: "auto" })` on the item, or `block: "start"` when the item is taller than the list region (Requirement 3.6). The list region has `overflow-y: auto` so that the program can scroll it. The operator never has to.
- Phrase items use `--font-sans` at `calc(max(28px, …) * var(--text-scale))` on phones and 40 px from 1024 px, with `overflow-wrap: anywhere` so nothing is truncated (Requirements 3.2, 3.3).

**`LiveRegion.tsx` (new).** A polite `<p aria-live="polite" className="sr-only">` keyed by an `Announcement` id, so repeated text is announced again. The Phrases_Screen and the App use it.

### 13. Phrases navigator (`src/ui/phrases/phrases-nav.ts`, new, pure)

```ts
export type PhrasesView =
  | { readonly kind: "list"; readonly index: number }
  | { readonly kind: "edit"; readonly index: number }
  | { readonly kind: "actions"; readonly phrase: number; readonly index: number }
  | { readonly kind: "confirm-delete"; readonly phrase: number; readonly index: number }
  | { readonly kind: "confirm-restore"; readonly index: number };

export interface NavContext { readonly phrases: PhraseList; readonly message: string }

export type NavEffect =
  | { readonly type: "speak"; readonly text: string }
  | { readonly type: "add"; readonly text: string }
  | { readonly type: "move-up"; readonly index: number }
  | { readonly type: "delete"; readonly index: number }
  | { readonly type: "restore" }
  | { readonly type: "leave" }
  | { readonly type: "rejected"; readonly reason: string }
  | { readonly type: "announce"; readonly text: string };

export interface NavResult {
  readonly view: PhrasesView;
  /** The list after the effects; equal to ctx.phrases when nothing changed. */
  readonly phrases: PhraseList;
  readonly effects: readonly NavEffect[];
}

export const INITIAL_VIEW: PhrasesView;   // { kind: "list", index: 0 }
export function navItems(view: PhrasesView, ctx: NavContext): readonly ScanItemView[];
export function navTitle(view: PhrasesView, ctx: NavContext): string;
export function navReduce(view: PhrasesView, input: "next" | "choose" | "back", ctx: NavContext): NavResult;
export function addReasonText(reason: AddRejection): string;
```

Lists per view:

| View | Items | Title |
|---|---|---|
| list | each phrase, "Add current message", "Edit phrases", "Back" | Phrases |
| edit | each phrase, "Restore defaults", "Back" | Edit phrases |
| actions | "Move up" (Unavailable "Already first." at phrase 0), "Delete", "Back" | the phrase |
| confirm-delete | "Cancel", "Delete" | Delete "the phrase"? |
| confirm-restore | "Cancel", "Restore defaults" | Restore the default phrases? Phrases you added will be removed. |

`navReduce` rules:

- `next`: `scan.reduce` with `next` over `navItems(view, ctx).length` (wraps), then `announce` with the label, plus "Unavailable. {reason}" for an Unavailable_Item (Requirements 4.2, 4.3, 7.2, 7.7).
- `back`: confirm-delete → actions at Delete (index 1). confirm-restore → edit at Restore defaults (index `phrases.length`). actions → edit at the same phrase. edit → list at Edit phrases (index `phrases.length + 1`). list → `leave`. Each new view announces its title and highlighted item (Requirements 4.5, 7.4, 7.5, 7.6, 9.4, 10.4).
- `choose` in list: a phrase → `speak` with that phrase, same view (Requirements 5.1, 5.3). Add current message → if `addRejection` is non-null, `rejected` with the reason text. Otherwise `add`, the list grows by `addPhrase`, the view highlights the new phrase's index, and it announces "Added. {phrase}" (Requirements 6.1, 6.2, 6.9). Edit phrases → edit at 0. Back → `leave` (Requirement 4.6).
- `choose` in edit: a phrase → actions for it at Move up. It never emits `speak` (Requirements 7.3, 7.8). Restore defaults → confirm-restore at Cancel. Back → as `back`.
- `choose` in actions: Move up at phrase 0 → `rejected` "Already first.". Otherwise `move-up`, the view follows the phrase to `phrase − 1` at Move up, and it announces "Moved up. {p} of {length}", where `p` is the new 1-based position (index `phrase − 1` plus one) (Requirements 8.1 to 8.3). Delete → confirm-delete at Cancel (Requirement 9.1). Back → as `back`.
- `choose` in confirm-delete: Cancel → as `back`. Delete → `delete`, then edit at index `phrase` (the item now in that place, which may be Restore defaults), and it announces "Deleted. {phrase}" (Requirements 9.2, 9.3).
- `choose` in confirm-restore: Cancel → as `back`. Restore defaults → `restore`, then edit at 0, and it announces "Default phrases restored" (Requirements 10.2, 10.3).
- Every view's index is clamped with `updateListLength` against the current items before use, so a list that changed underneath can never leave the highlight out of range.

The reducer calls the Phrase_Ops itself to compute `phrases`. The controller then applies the same operation to the store. Both are the same pure function on the same list, so the results agree.

### 14. Phrases_Controller (`src/ui/phrases/phrases-controller.ts`, `usePhrasesController.ts`, new)

```ts
export interface PhrasesControllerDeps {
  hub: ScreenHub; clock: Clock; wallClock: WallClock; scheduler: Scheduler;
  speaker: Speaker; sound: SoundService; settings: ComposeSettingsStore;
  session: Session; phrases: PhrasesStore;
}
export interface PhrasesSnapshot {
  readonly view: PhrasesView;
  readonly title: string;
  readonly items: readonly ScanItemView[];
  readonly lastSaid: string | null;
  readonly announcement: Announcement;
  readonly activeSource: SwitchSource | null;
  readonly timing: EffectiveTiming;
  readonly now: number;
  readonly pressStartedAt: number | null;
  readonly speechUnavailable: boolean;
  readonly persistence: PhrasesPersistence;
  readonly settings: ComposeSettings;
}
export interface PhrasesController {
  getSnapshot(): PhrasesSnapshot; subscribe(l: () => void): () => void;
  start(): void; stop(): void;
  /** Fires on a "leave" effect. The App shows Compose. */
  onLeave(listener: () => void): () => void;
}
```

- **Press handling** mirrors the Compose_Controller: on `down`, record the press, `ensureRunning`, `startSidetone`, `playSounderDown`, emit at once (Requirement 4.8), request frames while the switch is down so the Hold_Meter fills. On `up` with a matching `down`: `stopSidetone`, `playSounderUp`, then `scanGesture(up − down, session.effective(source), twoSwitch, switchId)`. `ignored` changes nothing (Requirement 4.7). `next`, `choose` and `back` go to `navReduce`. An `up` with no matching `down` is ignored (Requirement 2.3).
- **Effects.** `speak` calls `speaker.speak(text)`, applies `log-phrase` to `session.getComposer()` with `clock.now()` and `wallClock.now()`, writes the result back with `session.setComposer`, sets `lastSaid` and announces "Spoken: {text}" (Requirements 5.1, 5.2, 5.4, 5.5). It plays "item chosen". `add`, `move-up`, `delete` and `restore` call the store and play "item chosen". `rejected` plays "rejected". `leave` fires `onLeave`. Nothing here calls the vocabulary store (Requirement 5.6).
- **Timing.** It never writes adaptive state (Requirement 2.5). Timestamps come from events and `clock`, and frames from `scheduler` (Requirements 4.10, 23.2). There is no timer that moves the highlight or leaves the screen (Requirement 4.9).
- **Interrupt** (alarm): drop the press, stop the sidetone, cancel the frame, keep the view.
- **Settings.** It applies `soundMode` and `voiceURI` on start and on change, as Compose does.

### 15. PhrasesScreen (`src/ui/phrases/PhrasesScreen.tsx`, `phrases.css`, new)

Layout at 360 × 640, top to bottom inside the Content_Column (same `.compose__page` gutters and spacing tokens, Requirement 3.1):

1. `Header` with `title="Phrases"` (56 px).
2. The visible list title in Fraunces, `--text-scale` aware (`navTitle`).
3. The list region (`flex: 1; min-height: 0; overflow-y: auto`) with `ScanList`. With an empty Phrase_List, a line above the items: "No phrases yet. Write a message in Compose, then choose Add current message." (Requirement 3.9).
4. The "Last said" line in large `--color-paper` type, shown after the first phrase spoken on this visit (Requirement 5.4). Then the persistent notices: "This device cannot speak aloud. Phrases are still written in the log." when `speechUnavailable` (Requirement 5.7), and "Phrases cannot be saved on this device. Changes will be lost when the page closes." when `persistence === "memory-only"` (Requirement 12.8, D4).
5. The meter row with `HoldMeter zoneNames={{ dot: "Next", dash: "Choose", menu: "Back" }}` (Requirement 3.8).
6. `BrassKey hint="Tap next · Hold choose · Long hold back"` with `min-height: calc(100dvh / 3)` (Requirement 3.7).

A `LiveRegion` carries the announcement. Colours are tokens only (Requirement 3.10). Phrase text is `--color-paper` on `--color-ink`, about 15:1 in Telegraph (Requirement 3.4).

Switch path (documented in the component's JSDoc): reached by choosing Phrases in the Action_Menu. Tap moves, hold chooses, long hold goes back one level. Every list ends with Back, and each Confirmation_Step starts with Cancel. The Brass_Key is the pointer switch target and has no scan position.

### 16. Menu items (`src/ui/compose/menu-registry.ts`)

```ts
export interface ComposeControllerActions {
  // existing members …
  /** Asks the App to show another screen. */
  navigate(target: "phrases"): void;
  /** Raises the alarm through the same channel as keyed SOS. */
  raiseAlarm(): void;
}

export const phrasesMenuItems: readonly MenuItem[] = [
  { id: "phrases", label: "Phrases", order: 35, action: (c) => c.navigate("phrases") },
];
export const alarmMenuItems: readonly MenuItem[] = [
  { id: "alarm", label: "Alarm", commandHint: "cmd:alarm", order: 900, action: (c) => c.raiseAlarm() },
];
```

- The App appends both to the registry, after `coreMenuItems` and `vocabularyMenuItems`. `buildMenuItems` gives Space, Delete, Speak, Phrases, Clear message, Clear learned words, Alarm, Close (Requirement 1.3). `ActionMenu.tsx` is not changed (Requirement 1.4).
- `ComposeController` gains `onNavigate(listener: (target: "phrases") => void)`. `navigate` queues the target, and `finishChoice` fires it after it has played "item chosen" and closed the menu (Requirement 1.2).
- `raiseAlarm` calls the existing alarm listeners, the same path as the Composer's `alarm-requested` event (Requirements 13.1, 13.3). Because the menu acts on the `up`, no press is down when the Alarm rises, and the overlay stays after the choosing press ends (Requirement 24.11). The "item chosen" cue is silent, because the Sound_Service is already in alarm mode.
- **Menu fit.** With three suggestions the menu now has 11 items. `ActionMenu` already switches to its dense layout above 6 items. The existing "fits 360 by 640" end-to-end test must still pass. If it does not, that is a conflict to raise, not a test to loosen.

### 17. App shell (`src/app/App.tsx`, `services.ts`)

- `AppServices` gains `session: Session`, `phrases: PhrasesStore`, `alarm: AlarmController` and `env` (for the window and document targets). `getServices()` builds the alarm controller with the real hub, and the App starts it once in an effect. The Welcome effect keeps calling `hub.start()`.
- `App` accepts optional `{ services?: AppServices; initialScreen?: Screen }` props for tests. `main.tsx` passes none.
- Structure:

```tsx
<>
  <div className="app__screen" inert={alarm.active}>{renderScreen(screen)}</div>
  {alarm.active ? <AlarmOverlay controller={services.alarm} snapshot={alarm} /> : null}
  <LiveRegion announcement={alarm.stoppedAnnouncement} />
</>
```

- `renderScreen`: `welcome` → `WelcomeScreen`. `compose` → `ComposeScreen` with deps whose `hub` is `services.alarm.screenHub`, `onAlarmRequested={services.alarm.raise}` and `onNavigate={() => setScreen("phrases")}`. `phrases` → `PhrasesScreen` with `onLeave={() => setScreen("compose")}`. `learn`, `settings`, `about` → `ScreenPlaceholder` (D5).
- When the Alarm stops, the screen value has not changed, so the same screen shows again (Requirement 19.2). The Message and log live in the session and are untouched (Requirement 19.3).

## Data Models

### Persisted phrases (`localStorage["sounder:v1:phrases"]`)

Written by Zustand `persist` through the guarded storage:

```json
{ "state": { "phrases": ["Yes", "No", "Thank you", "I need help", "I am in pain", "I am thirsty", "I need the bathroom", "Please wait", "I love you"] }, "version": 1 }
```

| Stored value | Result in memory | Written back? |
|---|---|---|
| absent | Default_Phrases | yes, on first change |
| `phrases: []` | empty list | no change |
| `phrases` with bad entries | valid entries in order, first 30 | on next change |
| not JSON, not an object, `phrases` not an array | Default_Phrases | on next change |
| `version` greater than 1 | Default_Phrases | never in this session (D4) |
| version below 1 or missing | `migratePhrases` then `parsePhrases` | yes (by `persist`) |

### Phrase

A string `p` with `p === normalisePhrase(p)`, `1 ≤ p.length ≤ 120`. A Phrase_List has at most 30 entries and no two entries with the same `phraseKey`.

### Session_State

```ts
{
  composer: ComposerState;                       // message, log, tape
  timing: Map<SwitchSource, { config: TimingConfig; adaptive: AdaptiveState | null }>;
}
```

In memory only, as today. It is not persisted, so a reload starts a new session.

### Composer log entry from a phrase

`{ text: "Thank you", timestamp: clock.now(), spokenAt: wallClock.now() }`, the same `LogEntry` shape as a spoken message, so `ConversationLog` shows it with no change.

### Alarm snapshot (UI)

See Component 9. `active` is true only in the machine's `active` state. In `draining` the overlay is already hidden and the switch `up` is still swallowed.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Reflection on the prework: about thirty criteria were testable as properties, and several were merged to remove overlap.

- 11.6 (no duplicates), 11.10 (every phrase valid, at most 30) and 11.1 (inputs not changed) are one list-validity invariant (Property 1).
- 6.1, 6.4 to 6.8, 11.2 and 11.3 are one add property checked against an oracle (Property 3).
- 4.2, 4.3, 7.2, 7.7 and 3.5 are one property about the highlight (Property 11).
- 4.5, 7.4, 7.5, 9.4 and 10.4 are one property about Back and long hold (Property 13).
- 17.2, 17.3, 17.4, 17.12 and 19.6 are one property about what can stop the Alarm from the switch (Property 20).
- 13.7 and 22.4 are one property about raise and stop outputs (Property 19).
- 17.5 and 18.3 are one property about swallowing the release of the stopping press (Property 21).
- Criteria about layout, type size, colour and contrast (3.1 to 3.4, 3.7, 3.10, 14.1 to 14.5, 14.8, 14.9) are UI rendering. They are covered by component tests and axe, not properties.

### Property 1: Phrase lists stay valid under any operations

*For any* valid starting Phrase_List (including the Default_Phrases) and *any* sequence of add (with arbitrary text, including whitespace, mixed case, duplicates and over-long strings), move up and delete (with arbitrary integer positions) operations, every resulting list has at most 30 entries, every entry equals `normalisePhrase` of itself and is 1 to 120 characters long, no two entries share a `phraseKey`, and no input array was changed.

**Validates: Requirements 11.1, 11.6, 11.10**

### Property 2: Only accepted adds and valid deletes change the length

*For any* valid Phrase_List and *any* sequence of add, move up and delete operations, each step changes the length by +1 exactly when it is an accepted add, by −1 exactly when it is a delete at a position inside the list, and by 0 otherwise. Move up at index 0 or outside the list, and delete outside the list, return the same array.

**Validates: Requirements 11.4, 11.5, 11.8**

### Property 3: Add appends the normalised text or gives the first reason

*For any* valid Phrase_List and *any* text, `addPhrase` either appends `normalisePhrase(text)` at the end and leaves every earlier entry in place, or returns the same list with the reason that an independent oracle gives (empty, then duplicate by Phrase_Key, then over 120 characters, then a full list of 30). It accepts exactly when the oracle gives no reason, and `addRejection` returns the same reason.

**Validates: Requirements 6.1, 6.4, 6.5, 6.6, 6.7, 6.8, 11.2, 11.3**

### Property 4: Move up is an adjacent swap

*For any* valid Phrase_List and *any* index `i` with `0 < i < length`, `movePhraseUp(list, i)` equals the list with entries `i − 1` and `i` swapped. *For any* index at all, the result holds exactly the same entries as the input as a multiset.

**Validates: Requirements 8.1, 11.7**

### Property 5: Delete removes one entry and keeps the order

*For any* valid Phrase_List and *any* index `i` inside the list, `deletePhrase(list, i)` equals `list.slice(0, i).concat(list.slice(i + 1))`.

**Validates: Requirements 9.2**

### Property 6: Restore defaults gives the default list

*For any* valid Phrase_List, `restoreDefaultPhrases()` returns a list equal to `DEFAULT_PHRASES`, and the store's `restoreDefaults()` then reports that list.

**Validates: Requirements 10.2, 11.9**

### Property 7: Parsing any stored value is total and keeps the valid entries

*For any* JSON-like value (objects, arrays, strings, numbers, null, nested structures, and arrays mixing valid phrases, non-strings, blank strings, strings over 120 characters and case-variant duplicates), `parsePhrases` does not throw and returns a valid Phrase_List. When the value is an object whose `phrases` is an array, the result equals an oracle that keeps, in order, each string entry that is non-empty and at most 120 characters after normalising and whose Phrase_Key is new, and then takes the first 30. Otherwise the result equals the Default_Phrases.

**Validates: Requirements 12.4, 12.5, 12.6, 12.10**

### Property 8: Persistence round trip

*For any* valid Phrase_List, `parsePhrases(JSON.parse(JSON.stringify(serialisePhrases(list))))` equals the list. *For any* value `v`, `parsePhrases(serialisePhrases(parsePhrases(v)))` equals `parsePhrases(v)` (parsing is idempotent).

**Validates: Requirements 12.9**

### Property 9: Logging a phrase changes only the log

*For any* Composer_State reached by arbitrary Composer inputs and *any* text that is non-empty after trimming, applying `log-phrase` leaves `message` and `tape` unchanged, appends exactly one entry whose text is the trimmed text and whose `spokenAt` is the supplied wall-clock time, and returns one `phrase-spoken` event and no `spoken` event.

**Validates: Requirements 5.2, 5.6, 6.3**

### Property 10: Scan gestures agree with the classifier

*For any* press duration, *any* EffectiveTiming built from a TimingConfig in range and an adaptive state, *any* keying mode and *any* switch id, `scanGesture` returns `ignored` exactly when `classifyPress` returns `ignored`, and `back` exactly when it returns `long-hold`. In one-switch mode it returns `next` for a dot and `choose` for a dash. In two-switch mode the `dot` switch gives `next` and the `dash` switch gives `choose` for any duration that is neither ignored nor a long hold.

**Validates: Requirements 2.4, 4.7**

### Property 11: The highlight is always valid and wraps

*For any* Phrase_List, *any* Message and *any* sequence of `next`, `choose` and `back` inputs applied with `navReduce` (with the list updated by each result), the view's index is always within `navItems(view, ctx)`. A run of `n` `next` inputs on a view with `n` items returns to the starting index, and each `next` announces the newly highlighted label, followed by its reason when it is an Unavailable_Item.

**Validates: Requirements 3.5, 4.2, 4.3, 7.2, 7.7**

### Property 12: Each view lists its items in the declared order

*For any* Phrase_List and Message, `navItems` for the list view is the phrases in list order followed by "Add current message", "Edit phrases" and "Back". For the edit view it is the phrases followed by "Restore defaults" and "Back". For actions it is "Move up", "Delete", "Back". For each Confirmation_Step it is "Cancel" followed by the confirm item. Every list ends with Back or starts with Cancel.

**Validates: Requirements 4.1, 7.1, 7.3, 9.1, 10.1**

### Property 13: Back always leads out, one level at a time

*For any* reachable view and context, `back` (and `choose` on Back or Cancel) moves to the parent view with the item that led to the child highlighted: confirm-delete to actions at Delete, confirm-restore to edit at Restore defaults, actions to edit at the same phrase, edit to list at Edit phrases, and list to a `leave` effect. From any view, at most four `back` inputs produce `leave`, and no `back` changes the Phrase_List.

**Validates: Requirements 4.5, 4.6, 7.4, 7.5, 9.4, 10.4**

### Property 14: Only choosing a phrase in the list view speaks

*For any* sequence of inputs, a `speak` effect occurs exactly when the input is `choose` in the list view with a phrase highlighted. That effect carries that phrase's text, and the result keeps the same view, the same index and the same Phrase_List. No input in the edit, actions or confirmation views ever produces `speak`.

**Validates: Requirements 5.1, 5.3, 7.8**

### Property 15: Choosing an Unavailable_Item changes nothing

*For any* view whose highlighted item is an Unavailable_Item (Add current message with a rejection, or Move up on the first phrase), `choose` returns the same view and the same Phrase_List, with exactly one `rejected` effect carrying the item's reason.

**Validates: Requirements 6.9, 8.3**

### Property 16: The highlight follows a list change

*For any* Phrase_List and Message for which Add current message is available, choosing it leaves the list view highlighting the new last phrase. *For any* phrase position `p`, confirming its deletion leaves the edit view at index `p`, which is valid in the new list. *For any* phrase position `p > 0`, Move up leaves the actions view for position `p − 1` with Move up highlighted.

**Validates: Requirements 6.2, 8.2, 9.3, 10.3**

### Property 17: The Alarm_Machine is total

*For any* state reachable from `initialAlarmState` and *any* sequence of raise, down, up, tick, cancel-press and stop-button events with arbitrary timestamps (equal, decreasing or far apart), arbitrary `pressInProgress` flags and arbitrary `longHoldMs` values (including 0, negative, NaN and Infinity), `alarmReduce` does not throw and returns one of the three state kinds, with a live press only when its `longHoldMs` is finite and positive.

**Validates: Requirements 22.1, 22.2**

### Property 18: Idle passes switch events through, and nothing else does

*For any* reachable state and *any* down, up or cancel-press event, `consumed` is false and the state is unchanged when the state is idle, and `consumed` is true otherwise. In idle, tick and stop-button leave the state unchanged with no output.

**Validates: Requirements 17.1, 22.3**

### Property 19: Raise and stop outputs alternate

*For any* event sequence, the `raised` and `stopped` outputs strictly alternate, starting with `raised`. Every `raise` while the state is active produces no output and leaves the state unchanged.

**Validates: Requirements 13.7, 22.4**

### Property 20: Only a long hold begun during the Alarm stops it from the switch

*For any* sequence of events after a raise that contains no stop-button: the Alarm stops exactly at the first tick or up at which a press that went down during the active state (with no cancel-press or up since) has been held for at least its `longHoldMs`. A pre-alarm press, a press ended by cancel-press, a press released before its `longHoldMs`, and any number of ticks with no press down never stop it.

**Validates: Requirements 17.2, 17.3, 17.4, 17.9, 17.12, 19.6**

### Property 21: The release of a stopping press is swallowed

*For any* active state with a press down (live or pre-alarm), after the Alarm stops (by tick on reaching the long hold, or by stop-button), the next up is consumed with an `up-consumed` output and the state becomes idle. The event after that, in idle, is not consumed. When the stop happens on the up itself, that up is consumed and the state is idle at once.

**Validates: Requirements 17.5, 18.3**

### Property 22: The stepped Stop_Meter changes at most three times a second

*For any* `longHoldMs` from 240 to 24,000 and *any* sampling of elapsed times, `stopMeterReading(…, reducedMotion = true)` is non-decreasing in elapsed time, takes only values in `{0, 1/steps, …, 1}`, and changes value at most three times within any 1,000 ms window of elapsed time. With reduced motion off, the fraction is `clamp(elapsed / longHoldMs, 0, 1)`.

**Validates: Requirements 21.1, 21.3**

### Property 23: One alarm cycle has the declared shape

*For any* sample rate from 8,000 to 96,000 Hz, `renderAlarmCycle(rate)` has `rate × 1.0` samples (rounded), every sample lies in [−1, 1], the first and last samples and the samples at the 500 ms tone change are 0, no step between consecutive samples within the 6 ms ramps exceeds the ramp's slope bound, and counting zero crossings gives 960 ± 2 % cycles per second in the first half and 720 ± 2 % in the second.

**Validates: Requirements 15.2, 15.4**

## Error Handling

| Situation | Behaviour | Where |
|---|---|---|
| No `speechSynthesis` or no voices | Phrases are still logged and shown in "Last said", and a persistent line says the device cannot speak aloud. The Alarm_Overlay shows "This device cannot speak aloud." and `speak` is never called | Phrases_Controller, Alarm_Controller |
| No `AudioContext`, or no buffer support | Alarm status `unavailable`. The overlay shows its line. The Alarm stays active and can be stopped as usual | Sound_Service |
| Audio context suspended or interrupted | Status `blocked` with its line. Each switch down calls `ensureRunning()`. `statechange` to `running` removes the line | Sound_Service, Alarm_Controller |
| Any Web Audio call throws | Caught. The status becomes `unavailable` for this Alarm. Visual parts are unaffected | Sound_Service |
| localStorage missing or `getItem` throws | Default_Phrases in memory, `persistence = "memory-only"`, the notice line is shown | Phrases_Store |
| `setItem` throws (quota, private mode) | The list stays in memory, `writeFailed` is set, the notice line is shown and stays | Phrases_Store |
| Stored value malformed or partly invalid | `parsePhrases` repairs it. It never throws | Phrase_Ops |
| Stored version newer than 1 | Defaults in memory, never written in this session (D4). The notice line is shown | Phrases_Store |
| Phrase_List changes under a view (for example a delete) | Every index is clamped with `updateListLength` before use | Phrases navigator |
| Raise during a hub dispatch | Interrupts are deferred until the dispatch returns, so no controller is re-entered | Alarm_Controller |
| Press stuck when the window blurs or the tab hides | Capture-phase listener sends `cancel-press`. The Alarm stays active. The hub's own `up` is consumed | Alarm_Controller |
| A press in flight across a screen change | The new screen ignores the unmatched `up` | Each controller |
| A switch key while the Stop_Button has focus | Ignored. Only a pointer click (`detail > 0`) or Enter stops the Alarm | AlarmOverlay |
| Effective long hold invalid (cannot happen from `effectiveTiming`) | The press is not live. The Stop_Button still works | Alarm_Machine |

Every message is one sentence that says what happened and what to do. Nothing that carries information disappears on a timer.

## Testing Strategy

The feature has a pure core that suits property-based testing (Phrase_Ops, parser, navigator, scan gesture, Alarm_Machine, Stop_Meter, alarm waveform) and a shell (React components, Web Audio, speech, storage) that is covered by example tests and end-to-end tests. Property tests use **fast-check**. Each property is implemented by one property test with at least 100 runs (`{ numRuns: 100 }` or more), tagged with a comment:

```ts
// Feature: phrases-and-alarm, Property 20: Only a long hold begun during the Alarm stops it from the switch
```

A failing property's shrunk counter-example is kept as an example test next to it and recorded in `docs/build-log.md` (Requirement 24.13).

### Property tests

| File | Properties |
|---|---|
| `src/state/phrases.property.test.ts` | 1, 2, 3, 4, 5, 6 |
| `src/state/phrases-persist.property.test.ts` | 7, 8 |
| `src/compose/composer-phrase.property.test.ts` | 9 |
| `src/ui/shared/scan-gesture.property.test.ts` | 10 |
| `src/ui/phrases/phrases-nav.property.test.ts` | 11, 12, 13, 14, 15, 16 |
| `src/engine/alarm-machine.property.test.ts` | 17, 18, 19, 20, 21 |
| `src/ui/alarm/stop-meter.property.test.ts` | 22 |
| `src/speech/alarm-sound.property.test.ts` | 23 |

Generators: phrase text from a mix of `DEFAULT_PHRASES`, case variants of them, whitespace-padded strings, strings of 100 to 140 characters and arbitrary unicode strings. Lists from `fc.uniqueArray` mapped through `parsePhrases`, so they are always valid and include lengths 0, 1, 29 and 30. Alarm event sequences from `fc.oneof` over the six event types with timestamps from a running sum of `fc.integer({ min: -50, max: 5000 })` deltas and `longHoldMs` from `fc.oneof(fc.integer({ min: 240, max: 24000 }), fc.constantFrom(0, -1, NaN, Infinity))`.

### Example tests

- **Alarm_Machine** (`src/engine/alarm-machine.test.ts`, Requirement 24.3): raise then a press held to L at a tick stops it with `stopped(long-hold)`; taps and holds below L leave it active; a pre-alarm press held to 3 × L does not stop it and its up is consumed; the up after a stopping long hold is consumed and the following down in idle is not; a second raise while active gives no output; stop-button with no press goes idle and with a press goes draining; cancel-press during a hold leaves it active and the later up does nothing; every event while idle gives no output.
- **Phrase_Ops and store** (`phrases.test.ts`, `phrases-store.test.ts`): the default list; each rejection reason's text; writes to `sounder:v1:phrases` with version 1; absent → defaults; `[]` → empty; newer version → defaults and the stored string unchanged after a change; `throwingStorage()` → `memory-only`.
- **Session and Compose** (`session.test.ts`, `compose-controller.test.ts`): a second controller on the same session sees the same Message, log and adaptive state, with an initial Keyer (Requirements 2.1, 2.2); an unmatched up is ignored; the interrupt handler drops the press, clears the sequence and closes the menu (Requirements 13.5, 19.4); choosing Phrases plays "item chosen", closes the menu and fires `onNavigate`; choosing Alarm fires the alarm listeners; the registry order with all item groups (Requirement 1.3).
- **Phrases_Controller** (`phrases-controller.test.ts`): down gives sidetone and sounder calls and an emit in the same call (Requirement 4.8); no frame is requested while idle (Requirement 4.9); speaking calls `speak`, logs with the wall-clock time and never calls the vocabulary (Requirements 5.1, 5.2, 5.6); `speechUnavailable` still logs (Requirement 5.7); adaptive state unchanged after many presses (Requirement 2.5); cues for chosen and rejected.
- **Alarm_Controller** (`alarm-controller.test.ts`, fake hub, clock, scheduler, sound, speaker and event targets): events forwarded only while idle; deferred interrupt during a dispatch; `startAlarm` once and `speak("I need help")` once after `overlayShown`; `stopAlarm` and `cancel()` on stop; "Alarm stopped" announced; frames requested only while a live press is down; a capture-phase blur before the hub's up ends the press without stopping; two-switch dot and dash long holds both stop; adaptive state unchanged (Requirement 17.6).
- **Sound_Service** (`sound-service.test.ts`, Requirement 24.4): buffer source with `loop = true`; gain ramps from 0 to 1.0 over 6 ms; gain 1.0 in `tone`, `sounder` and `off`; stop ramp ends by 20 ms; sidetone and cues silent while the alarm sounds; status `unavailable` with no context, `blocked` while suspended, `playing` after a `statechange` to running.
- **Components**: `ScanList` (one highlighted item, Unavailable text, `scrollIntoView` called), `AlarmOverlay` (alertdialog named by the heading, focus moved to the dialog and restored, Stop_Button ignores a click with `detail = 0` and a Space key, Enter stops, body has `data-switch-target`, status lines per status, no animation class under reduced motion), `PhrasesScreen` (empty-list line, notices, meter zone names Next, Choose, Back).
- **App** (`App.test.tsx`, Requirement 24.5): for each of the six screen values (`initialScreen`), raising the Alarm shows the overlay, the screen container has `inert`, and stopping shows the same screen again.
- **Layering** (`src/compose/layering.test.ts`): `src/engine/alarm-machine.ts` imports nothing outside the engine; `src/state/phrases*.ts` import nothing from `src/ui`; `src/ui/alarm` and `src/ui/phrases` do not import `src/app`; no new file under `src/engine`, `src/state/phrases*`, `src/ui/phrases` or `src/ui/alarm` calls `Date.now`, `performance.now`, `setTimeout` or `setInterval` (Requirements 15.8, 23.2).

### End-to-end tests (Playwright, `tests/e2e/`)

All flows use only Space keydown and keyup through the existing helpers, the fake clock from `openApp`, the
 fake speech from `installFakeSpeech`, and the `PRESS` timings. None uses `SAFE_PAUSE` (Requirement 24.6). New helpers in `tests/e2e/helpers/switch.ts`:

- `highlightedScanLabel(page)`: the label of `[data-testid="scan-item"][data-highlighted="true"]`.
- `scanListTo(page, label, maxTaps = 40)`: taps until that label is highlighted, and fails after `maxTaps`.
- `setTheme(page, theme)`: test set-up only. It sets `theme-high-contrast` or `theme-paper` on `<html>` with `page.evaluate`, because the theme setting comes in a later spec. It is not an operator action.

| File | Flow | Requirement |
|---|---|---|
| `phrases.spec.ts` | `wake`, `longHold`, `scanTo("Phrases")`, `hold`; then `tap`, `tap`, `hold`. `spokenTexts` contains "Thank you". `longHold` back to Compose. The log shows "Thank you" | 24.7 |
| `phrases.spec.ts` | Key "HI" with `keyLetters`, open Phrases, `scanListTo("Add current message")`, `hold`: the list ends with "Hi". `scanListTo("Edit phrases")`, `hold`, `scanListTo("Hi")`, `hold`, `hold` (Move up): "Hi" is ninth and "Moved up. 9 of 10" is announced. `scanListTo("Delete")`, `hold`, `tap`, `hold`: "Hi" is gone. `scanListTo("Restore defaults")`, `hold`, `tap`, `hold`: the Default_Phrases. The visible list is checked after each step | 24.8 |
| `phrases.spec.ts` | A long hold on each of the Edit_List, the Phrase_Actions and a Confirmation_Step goes back one level. The list never moves on its own while fake time runs for 60 s | 4.9, 7.4, 7.5 |
| `alarm.spec.ts` | Key "HI", then `keyPattern("...---...")`. The overlay is visible, `spokenTexts` contains "I need help", and the Message is still "Hi" after the alarm is stopped | 24.9 |
| `alarm.spec.ts` | During the Alarm: `tap`, `hold`, the overlay stays. `longHold`: the overlay is gone before the key is released (checked after `runFor(PRESS.longHold)` with Space still down), and Compose shows "Hi" unchanged | 24.10 |
| `alarm.spec.ts` | `longHold`, `scanTo("Alarm")`, `hold`: the overlay appears and stays after the release, and through 30 s of fake time, until a `longHold` | 24.11 |
| `phrases-alarm-a11y.spec.ts` | For each theme (Telegraph, High contrast, Paper): `AxeBuilder` with the `color-contrast` rule enabled on the Phrases_Screen, the Edit_List, the Delete Confirmation_Step and the Alarm_Overlay. `violations` is empty. The Phrases_Screen at 360 × 640 has no page scroll and a Brass_Key at least a third of the height | 24.12, 3.7, 14.8 |

The fake clock also drives `requestAnimationFrame`, so the Alarm_Controller's ticks and the Compose Keyer's ticks run on fake time. axe needs real timers, so each axe test calls `page.clock.resume()` first, as the existing a11y tests do.

### Not covered by automated tests

- The loudness of the alarm on a real device, and how it sounds next to the device's own volume (decision 16). This is checked by hand on a phone and noted in `docs/build-log.md`.
- Whether the overlay reads as calm and unmistakable. This is reviewed against `design-language.md` with screenshots added to `docs/screenshots/`.

### Completion

`npm run check` and `npm run test:e2e` pass (Requirement 24.14). Each finished task is ticked in tasks.md and gets one line in `docs/build-log.md`. The README is updated for Phrases, the Alarm, the new folders and the new tests. No git commit is made (Requirement 25).
