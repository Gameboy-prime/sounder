# Design Document: Compose Screen

## Overview

The Compose screen is the heart of Sounder: the operator keys Morse with one switch, sees it decoded in real time, and speaks it aloud. This spec delivers five parts, matching the layering rule in `structure.md`:

| Part | Location | Responsibility |
|---|---|---|
| Composer | `src/compose/` | Pure reducer: Message, Conversation_Log, Tape_History |
| Speech | `src/speech/` | Speaker (speechSynthesis) and Sound_Service (Web Audio) behind small interfaces |
| Compose_Controller | `src/ui/compose/useComposeController.ts` | Wires Switch_Hub → Keyer/Scan → Composer → Speaker/Sound_Service |
| Compose_Screen | `src/ui/compose/` | React screen: log, message, tree, tape, hold meter, key, action menu |
| State | `src/state/` | `settings-store.ts`: Sound_Mode, voice, text size, keying mode |

`src/engine/` and `src/input/` are used exactly as they exist today (see Components and Interfaces below for the exact exported functions this spec calls). Their behaviour and public API are unchanged. Suggestions, shorthand, quick phrases, the alarm's actual siren, and the learn and settings screens are later specs; this spec exposes their extension points: a `spoken`/`alarm-requested`/`nothing-to-say` event surface from the Composer, a `MenuItemRegistry` the Action_Menu renders without modification, and an empty suggestion-strip region.

Every section below is written against `one-switch.md`. The switch path for Compose is already fixed by the requirements: a press on Welcome opens Compose; while the Action_Menu is closed, presses key Morse through the Keyer; a long hold opens the Action_Menu; while it is open, a dot taps to the next item, a dash chooses, a long hold closes it (or cancels a confirmation).

## Research notes

- **`speechSynthesis` chunking at ~160 characters.** Chrome has a long-standing bug where utterances longer than about 200 characters stop firing `boundary`/`end` events and can hang. Splitting at sentence or word boundaries and queuing multiple `SpeechSynthesisUtterance`s avoids it. No new dependency: the splitter is a small pure function in `src/speech/`.
- **`voiceschanged`.** Voices are not guaranteed to be populated on the first `getVoices()` call in any browser; the real Speaker subscribes to `speechSynthesis.onvoiceschanged` and the interface takes an injected `speechSynthesis`-shaped object so tests can supply a fake that fires the event synchronously.
- **AudioContext autoplay policy.** Browsers block audio until a user gesture. Requirement 8.1 ("create or resume on the first switch press") is this gesture; the Sound_Service's `ensureRunning()` is called from the same handler that processes the first `SwitchEvent`, which is itself a user gesture (key, pointer or gamepad).
- **`@axe-core/playwright`.** Already a dev dependency (`package.json`). Used exactly as `tech.md` specifies, once per Action_Menu state (closed, open), per Requirement 19.6.

No new runtime dependency is needed for this spec. Zustand (already a dependency, used with its `persist` middleware per `tech.md`) backs the Compose_Settings_Store; nothing else is added.

## Architecture

```mermaid
flowchart TD
    subgraph engine["src/engine (unchanged)"]
        KEYER["keyerReduce"]
        SCAN["scanReduce"]
        CLASSIFY["classifyPress"]
        ET["effectiveTiming"]
        CODEC["decode / encode"]
    end

    subgraph input["src/input (unchanged)"]
        HUB["SwitchHub"]
    end

    subgraph compose["src/compose (new)"]
        COMPOSER["composerReduce"]
    end

    subgraph speech["src/speech (new)"]
        SPEAKER["Speaker"]
        SOUND["Sound_Service"]
    end

    subgraph state["src/state (new)"]
        SETTINGS["Compose_Settings_Store"]
    end

    subgraph ui["src/ui/compose (new)"]
        CTRL["Compose_Controller\n(useComposeController)"]
        SCREEN["Compose_Screen"]
    end

    HUB -- SwitchEvent --> CTRL
    CTRL -- KeyerEvent --> KEYER
    CTRL -- ScanEvent --> SCAN
    KEYER -. uses .-> CLASSIFY & ET & CODEC
    CTRL -- KeyerOutput / Command --> COMPOSER
    COMPOSER -- "spoken" event --> CTRL
    CTRL -- speak(text) --> SPEAKER
    CTRL -- play*() --> SOUND
    SETTINGS -- Sound_Mode, voice, textScale, keyingMode --> CTRL
    CTRL -- ComposerState, ScanState, EffectiveTiming --> SCREEN
    SCREEN -- renders --> OPERATOR[/operator/]
```

Dependency direction matches `structure.md`: `compose` imports only `engine`; `speech` and `state` expose interfaces; `ui/compose` depends on all of them and contains no Morse or timing logic of its own — every decoded value and every timing value it shows comes from `engine` or the Compose_Controller.

### Sequence: one keyed letter

```mermaid
sequenceDiagram
    participant Switch as Switch_Hub
    participant Ctrl as Compose_Controller
    participant Keyer as keyerReduce
    participant Comp as composerReduce
    participant Scr as Compose_Screen

    Switch->>Ctrl: SwitchEvent {down, t0}
    Ctrl->>Scr: key visually depressed (same frame)
    Ctrl->>Keyer: KeyerEvent down
    Switch->>Ctrl: SwitchEvent {up, t1}
    Ctrl->>Keyer: KeyerEvent up
    Keyer-->>Ctrl: [{type: element, value: dot, sequence: [dot]}]
    Ctrl->>Scr: ink dot on Tape (same frame)
    Ctrl->>Comp: apply element output
    Note over Ctrl: next animation frame, sequence non-empty
    Ctrl->>Keyer: KeyerEvent tick
    Keyer-->>Ctrl: [{type: character, value: "E"}] (after letter pause)
    Ctrl->>Comp: apply character output
    Comp-->>Ctrl: new ComposerState {message: "E"}
    Ctrl->>Scr: announce "E" via Live_Region
```

## Components and Interfaces

### 1. Composer (`src/compose/composer.ts`)

A pure reducer, named `composerReduce`, taking the engine's own output types directly — no re-wrapping:

```typescript
// src/compose/types.ts
import type { KeyerOutput, CommandCode } from "../engine";

export interface TapeEntry {
  readonly kind: "element" | "letter" | "rejected";
  readonly element?: Element;           // kind === "element"
  readonly letter?: string;             // kind === "letter"
  readonly sequence?: readonly Element[]; // kind === "rejected"
  readonly timestamp: number;
}

export interface LogEntry {
  readonly text: string;
  readonly timestamp: number;
}

export interface ComposerState {
  readonly message: string;
  readonly log: readonly LogEntry[];
  readonly tape: readonly TapeEntry[];
}

export type ComposerInput =
  | KeyerOutput                                          // element | character | space | command | long-hold | rejected
  | { type: "menu-command"; command: CommandCode | "clear-confirmed" | "delete-char"; timestamp: number };

export type ComposerEvent =
  | { type: "spoken"; text: string }
  | { type: "nothing-to-say" }
  | { type: "alarm-requested" };

export interface ComposerResult {
  state: ComposerState;
  events: readonly ComposerEvent[];
}

export function initialComposerState(): ComposerState;
export function composerReduce(state: ComposerState, input: ComposerInput): ComposerResult;
export function sentenceCase(message: string): string;
```

`composerReduce` imports only from `src/engine` and `src/compose` (Requirement 20.1) and contains no React import. It never reads a clock: every timestamp it uses is the one carried on the `KeyerOutput` or `ComposerInput` it receives (Requirement 9.7's "time is injected" rule extends here).

Dispatch table, one case per `KeyerOutput`/`ComposerInput` variant (totality — Requirement 6.2):

| Input | Message change | Tape change | Log change | Event |
|---|---|---|---|---|
| `element` | none | append inked entry | — | — |
| `character` | append char, re-apply `sentenceCase` | append letter entry | — | — |
| `space` | append one space (subject to the no-leading/no-double-space rule) | — | — | — |
| `command: cmd:space` | same as `space` | — | — | — |
| `command: cmd:delete-char` / `menu-command: delete-char` | drop last char, re-apply `sentenceCase` | — | — | — |
| `command: cmd:delete-word` | drop last word + trailing spaces | — | — | — |
| `command: cmd:speak` / `menu-command: cmd:speak` | clear if trimmed non-empty | — | append `{text: trim(message), timestamp}` if trimmed non-empty | `spoken` if non-empty, else `nothing-to-say` |
| `command: cmd:alarm` | none | — | — | `alarm-requested` |
| `menu-command: clear-confirmed` | clear | — | none | — |
| `rejected` | none | append struck-through entry | — | — |
| `long-hold` | none | — | — | — |

`sentenceCase` is exported standalone (Requirement 1.3/1.4/1.5/1.6) so the property test can call it directly as well as through the reducer.

**Sentence_Case and Pronoun_I (follow-up, Requirements 1.9 to 1.11 and 6.9 to 6.11).** `sentenceCase` lower-cases the whole message first and then decides the case of each letter from two rules:

1. Sentence start, as before: the first letter of the message and the first letter after ". ", "? " or "! " are upper case. This rule looks only at characters before the letter.
2. Pronoun_I: an "i" is upper case when it is at the start of the message or follows a character that is not a letter or digit, and the run of characters after it up to the next Word_Boundary (start or end of message, or any character that is not a letter, digit or apostrophe) is one of `""`, `"'"`, `"'m"`, `"'l"`, `"'ll"`, `"'v"`, `"'ve"`, `"'d"`. This rule looks ahead, but never past the end of the current word.

Decisions and consequences:

- **Trailing lone "i" is capitalised.** End of message is a Word_Boundary, so "ok i" shows "Ok I" while the operator pauses. If "t" follows, `sentenceCase` is re-applied to "ok it" and the "i" goes back to lower case. Because the Composer re-applies `sentenceCase` after every change (Requirement 1.3), no extra state is needed. Treating the end of the message as a boundary is also what keeps `sentenceCase(m) + " " === sentenceCase(m + " ")`: adding a space never changes the text before it, which the suggestions-and-shorthand Property 3 ("Ending a shorthand token never expands it") relies on.
- **Incomplete contractions** `'`, `'l` and `'v` count, so "I" does not flicker to "i'" and back while "I'll" or "I've" is keyed. "i'x", "ill", "it", "pi", "hi" and "i2" keep a lower-case "i".
- **Idempotence.** The output is a function of `message.toLowerCase()` alone, and `sentenceCase(m).toLowerCase() === m.toLowerCase()`, so `sentenceCase(sentenceCase(m)) === sentenceCase(m)`. The current loop already derives case from position rather than from the input's case; the new look-ahead must also compare lower-cased characters.
- **Prefix stability.** The earlier argument "each character is decided only from the characters before it" is no longer true, because rule 2 looks ahead. The replacement argument: rule 2 never looks past the next Word_Boundary. So for any `p` that is empty or ends with a Word_Boundary character, and any `s`, `sentenceCase(p + s)` starts with `sentenceCase(p)`. `acceptText`'s `head` is empty or ends with a space, so `head` is still unchanged by `sentenceCase(head + clean + " ")` and suggestions-and-shorthand Requirements 5.2 and 16.1 still hold.
- **Appending can re-case the previous letter.** Appending "t" to "Ok I" gives "Ok it". Requirement 1.2 ("append the character") and Property 2 hold when the message is compared case-insensitively, which is how the Property 2 test already checks it. Property 5 (delete undoes append) still holds: deleting the "t" re-cases "ok i" to "Ok I", which was the message before the append.

The `cmd:delete-char` menu item (Requirement 3.1 "or the Delete menu item is chosen") and `cmd:speak`'s "or the Speak menu item is chosen" are expressed as the same `ComposerInput` variants the Keyer would have produced — the Action_Menu's action for those items simply constructs a `menu-command` with the current controller timestamp. This keeps one code path for the two triggers instead of two.

### 2. Speech (`src/speech/`)

```typescript
// src/speech/speaker.ts
export interface SpeechSynthesisLike {
  speak(utterance: SpeechSynthesisUtterance): void;
  cancel(): void;
  getVoices(): SpeechSynthesisVoice[];
  addEventListener(type: "voiceschanged", listener: () => void): void;
}

export interface Speaker {
  speak(text: string): void;
  cancel(): void;
  isAvailable(): boolean;
  readonly voices: readonly SpeechSynthesisVoice[];
  setVoiceURI(uri: string | null): void;
  subscribeVoices(listener: () => void): () => void;
}

export function createSpeaker(synth: SpeechSynthesisLike | null): Speaker;
export function createFakeSpeaker(): Speaker & { spoken: readonly string[] };

// src/speech/chunk.ts — pure, used by createSpeaker
export function chunkForSpeech(text: string, maxLength?: number): readonly string[];
```

`createSpeaker(null)` models "no `speechSynthesis` on this browser": `isAvailable()` returns `false` permanently, satisfying Requirement 7.6 without a separate code path. `chunkForSpeech` splits at sentence boundaries first, then word boundaries, never mid-word, and never exceeds `maxLength` (default 160); it is pure and independently property-tested.

```typescript
// src/speech/sound-service.ts
export interface AudioContextLike {
  readonly state: "running" | "suspended" | "closed";
  resume(): Promise<void>;
  createOscillator(): OscillatorNode;
  createGain(): GainNode;
  readonly destination: AudioDestinationNode;
  readonly currentTime: number;
}

export interface SoundService {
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

export function createSoundService(factory: () => AudioContextLike | null): SoundService;
```

Each `play*` method is a no-op when `mode === "off"` or when the factory returned `null` (Requirement 8.4, 8.7) — callers never branch on availability themselves, so the Compose_Controller always calls these methods and the screen's visual cue is never skipped (Requirement 8.6/8.7's "keep every visual cue").

### 3. Compose_Settings_Store (`src/state/settings-store.ts`)

```typescript
export interface ComposeSettings {
  soundMode: SoundMode;            // "tone" | "sounder" | "off", default "tone"
  voiceURI: string | null;         // default null (browser default)
  textScale: number;               // default 1.0 (100%)
  keyingMode: KeyingMode;          // "one-switch" | "two-switch", default "one-switch"
}

export interface ComposeSettingsStore {
  getSettings(): ComposeSettings;
  setSoundMode(mode: SoundMode): void;
  setVoiceURI(uri: string | null): void;
  setTextScale(scale: number): void;
  setKeyingMode(mode: KeyingMode): void;
  subscribe(listener: (settings: ComposeSettings) => void): () => void;
}

export function createComposeSettingsStore(): ComposeSettingsStore; // backed by Zustand + persist
export function sanitiseSettings(value: unknown): ComposeSettings;  // pure; used by the persist migrate/merge step
```

Built with Zustand's `create` and `persist` (already a dependency; justification: "Zustand — already approved in `tech.md`, no new dependency"), storage key `sounder:v1:compose-settings`, `version: 1`. `persist`'s `merge` option calls `sanitiseSettings` on whatever `JSON.parse` returns from storage, so a malformed or missing value for any field falls back to that field's default (Requirement 11.4) without rejecting the fields that are valid. The store lives in `src/state`, imports nothing from `src/ui` (Requirement 11.6), and the React hook (`useComposeSettingsStore`) is exposed as a separate named export so `src/state`'s own module stays framework-agnostic at its core.

### 4. Compose_Controller (`src/ui/compose/useComposeController.ts`)

A hook returning the data the screen renders and no more:

```typescript
export interface ComposeControllerState {
  composer: ComposerState;
  keyerSequence: readonly Element[];      // for the Morse_Tree and Tape
  activeSource: SwitchSource | null;
  effectiveTiming: EffectiveTiming;       // for the Active_Source
  pressStartedAt: number | null;          // for the Hold_Meter, null when switch is up
  letterPauseStartedAt: number | null;    // for the Letter_Pause_Ring
  menu: { open: boolean; items: readonly MenuItem[]; scan: ScanState; confirmation: ConfirmationState | null };
  speechUnavailable: boolean;
  lastAnnouncement: string;               // text for the Live_Region
}

export function useComposeController(deps: {
  hub: SwitchHub;
  clock: Clock;
  scheduler: Scheduler;
  speaker: Speaker;
  sound: SoundService;
  settings: ComposeSettingsStore;
  menuRegistry: MenuItemRegistry;
}): ComposeControllerState;
```

Internally the controller holds, per `SwitchSource`, one `TimingConfig` (from `defaultTimingConfig(source)`, Requirement 9.2) and one `AdaptiveState | null`, plus one `KeyerState`, one `ScanState`, and the `ComposerState`. It subscribes to `hub.subscribe` once on mount and calls `hub.start()`/`hub.stop()` from a `useEffect` whose cleanup is `stop()` (Requirement 9.1).

**Dispatch.** On every `SwitchEvent`:

1. Update visual/press-start state and call the matching `Sound_Service` method synchronously, before anything else, so feedback lands in the same animation frame (Requirement 9.8, `one-switch.md` rule 7).
2. If the Action_Menu is closed: build a `KeyerEvent` from the `SwitchEvent`, call `keyerReduce(keyerState, event, timingConfig[source], adaptive[source])`; store the returned `state` and `adaptive`; fold the returned `outputs` into the Composer one at a time via `composerReduce`, handling `long-hold` by opening the Action_Menu (discarding the sequence that was mid-flight, per Requirement 10.6) instead of passing it to the Composer.
3. If the Action_Menu is open: classify the completed press with `classifyPress(durationMs, effectiveTiming(timingConfig[source], adaptive[source]))` and dispatch `next`/`choose`/`back` to `scanReduce` per the table in Requirement 10.2–10.5; an "ignored" classification is a no-op.

**Ticking.** A `requestFrame`-scheduled `tick` `KeyerEvent` is (re-)scheduled after every reduce call whenever `keyerState.sequence.length > 0 || keyerState.phase === "idle" && keyerState.spaceArmed` (the same condition `keyer.ts` itself uses to decide whether a `tick` can do anything), and is not scheduled otherwise (Requirement 9.5/9.6). The previous frame request is always cancelled before scheduling a new one, so at most one is pending.

**Command and event routing.** A `command` output with value `cmd:alarm` is applied to the Composer (which only emits `alarm-requested`, Requirement 5.1) and the event is re-exposed from the controller's return value as `events.alarm-requested` (an `EventTarget`-like emitter) for a later spec's alarm feature to subscribe to (Requirement 5.2). Every other `command` output and every `character`/`rejected` output is applied to the Composer and its resulting `events` are drained: `spoken` triggers `speaker.speak(text)` (Requirement 9.12), `character` outputs additionally set `lastAnnouncement` to the decoded letter (Requirement 9.11).

**Menu.** Opening discards the pending Keyer sequence and sets a flag that makes the `SwitchEvent.up` that ends the opening long hold a no-op (Requirement 9.9, 10.6); closing resets `keyerState` to `initialKeyerState()` and sets the matching flag for the closing long hold's `up` (Requirement 10.7). `scanReduce`'s `chosen` index resolves to a `MenuItem`; an item with no `confirm` field runs `item.action(controller)` immediately, closes the menu and calls `sound.playItemChosen()` (Requirement 10.8, 18.8); an item with a `confirm` field (only "Clear message" in this spec) instead replaces `menu.items`/`scan` with the two-item Confirmation_Step list (Requirement 18.10).

### 5. Menu_Item_Registry (`src/ui/compose/menu-registry.ts`)

```typescript
export interface MenuItem {
  readonly id: string;
  readonly label: string;
  readonly commandHint?: CommandCode;
  readonly order: number;
  readonly confirm?: { confirmLabel: string; cancelLabel: string };
  action(ctrl: ComposeControllerActions): void;
}

export function buildMenuItems(registry: readonly MenuItem[]): readonly MenuItem[]; // sorted by `order`
export const coreMenuItems: readonly MenuItem[]; // Space, Delete, Speak, Clear message, Close
```

`buildMenuItems` is the one pure function the Action_Menu component calls to turn a registry (this spec's five core items, plus whatever a later spec appends) into the ordered list it renders (Requirement 18.3, 18.4) — the component itself never special-cases an item by id.

### 6. Morse_Tree path function (`src/ui/compose/tree-paths.ts`)

```typescript
export interface TreeNode {
  readonly path: readonly Element[];
  readonly letter?: string;   // only when the path is a complete code
}

export function litPath(sequence: readonly Element[]): readonly (readonly Element[])[]; // every prefix of sequence, root included
export function isPrefixOfAnyCode(sequence: readonly Element[]): boolean;               // uses engine decode/table via encode-derived paths
export function treeNodes(maxDepth: number): readonly TreeNode[];                       // static structure, built once from codec table
```

`treeNodes` is built once at module load from the engine's own codec by walking `encode` of every supported character through its dot/dash path — the tree never hand-maintains a second copy of the Morse table (Requirement 16.6's "FOR ALL codes in the engine code table" is enforced structurally, not just tested). `litPath(sequence)` returns the root-to-current-node path; the Morse_Tree component lights exactly those nodes and, when `isPrefixOfAnyCode(sequence)` is true, additionally emphasises the sequence's two children.

### 7. Compose_Screen components (`src/ui/compose/`)

Presentational, one file each, no Morse or timing logic (Requirement 20.4): `ComposeScreen.tsx` (layout per Requirement 17.1/17.2), `BrassKey.tsx`, `HoldMeter.tsx`, `LetterPauseRing.tsx`, `Tape.tsx`, `MorseTree.tsx`, `ActionMenu.tsx`, `ConversationLog.tsx`, `MessageLine.tsx`. Each reads its values from `ComposeControllerState` and the theme tokens in `src/ui/theme.css`; none calls `effectiveTiming`, `classifyPress` or `decode` directly except through what the controller already computed, matching the `engine ← input ← compose ← ui ← app` layering.

`HoldMeter` computes its fill fraction and current zone with a small pure helper, `holdMeterZone(elapsedMs, timing: EffectiveTiming): { zone: "dot" | "dash" | "menu"; fraction: number }`, kept in `src/ui/compose/hold-meter.ts` so it can be property-tested against `classifyPress`'s own boundaries without rendering anything.

`Tape` filters `composer.tape` to the last 8000 ms with a pure helper `visibleTapeEntries(entries, nowMs, windowMs = 8000)` in `src/ui/compose/tape-window.ts`, kept separate from rendering for the same reason. (Changed by first-impressions task 13.1: the helper is now `visibleTapeGroups`, which groups first and keeps whole letters.)

## Data Models

```typescript
// Persisted (src/state), under "sounder:v1:compose-settings", version 1
interface ComposeSettings {
  soundMode: "tone" | "sounder" | "off";
  voiceURI: string | null;
  textScale: number;       // 0.5–2.0
  keyingMode: "one-switch" | "two-switch";
}

// In-memory only (src/compose)
interface ComposerState {
  message: string;
  log: readonly { text: string; timestamp: number }[];
  tape: readonly TapeEntry[];
}

interface TapeEntry {
  kind: "element" | "letter" | "rejected";
  element?: "dot" | "dash";
  letter?: string;
  sequence?: readonly ("dot" | "dash")[];
  timestamp: number;
}
```

No new persisted shape beyond `ComposeSettings`; the Composer, the menu and the tape are session state, rebuilt fresh each time the Compose screen mounts, consistent with Requirement 20's silence on persisting the message itself and with `tech.md`'s single `sounder:v1:*` namespace (this spec adds exactly one key under it).

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Elements never touch the Message

For any `ComposerState` and any `element` output, applying it leaves `message` byte-identical and appends exactly one inked `TapeEntry` carrying that element to `tape`.

**Validates: Requirements 1.7**

### Property 2: Character commit appends and re-cases

For any `ComposerState` and any `character` output with value `c`, applying it appends `c` to `message` (compared case-insensitively, because appending a letter or digit after a Pronoun_I re-cases that "i"), the result equals `sentenceCase(previousMessage + c)`, and `tape` gains exactly one `letter` entry carrying `c`'s upper-case form.

**Validates: Requirements 1.2, 1.4, 1.5, 1.6, 1.8**

### Property 3: Sentence case is a standing invariant

For any sequence of `ComposerInput`s applied in order from the initial state, after every step `message` equals `sentenceCase(message)`.

The test compares against `oracleSentenceCase` in `src/compose/test-helpers.ts`, an independent statement of Sentence_Case. The oracle splits the message at sentence ends, upper-cases the first letter of each segment and lower-cases the rest, and then upper-cases every Pronoun_I with one regular expression, independent of the implementation's character loop: `/(?<![\p{L}\p{N}])i(?=(?:'(?:m|ll?|ve?|d)?)?(?![\p{L}\p{N}']))/giu`.

**Validates: Requirements 1.3, 1.9, 6.4**

### Property 4: No leading or doubled space

For any sequence of `ComposerInput`s applied in order from the initial state, after every step `message` has no leading space and contains no two consecutive spaces.

**Validates: Requirements 2.1, 2.2, 2.3, 2.4, 6.3**

### Property 5: Delete undoes append

For any `ComposerState`, any character `c`, appending `c` and then applying `cmd:delete-char` returns `message` to its value before the append, and every other field of `ComposerState` is unchanged by the pair.

**Validates: Requirements 3.1, 3.3, 3.4, 6.5**

### Property 6: Delete word removes the trailing word and its spaces

For any `message` containing at least one non-space character, applying `cmd:delete-word` yields a `message` equal to `message` with its last word and all spaces immediately after it removed, re-cased, and never produces a leading or doubled space.

**Validates: Requirements 3.2, 3.5**

### Property 7: Speaking a non-empty message moves it to the log

For any `ComposerState` whose trimmed `message` is non-empty, and any timestamp `t`, applying `cmd:speak` at `t` yields a `log` equal to the previous `log` with `{ text: trim(message), timestamp: t }` appended, an empty `message`, and a `spoken` event carrying `trim(message)`; `tape` is unchanged.

**Validates: Requirements 4.1, 4.2, 6.6**

### Property 8: Speaking an empty message changes nothing

For any `ComposerState` whose trimmed `message` is empty, applying `cmd:speak` returns a `ComposerState` deep-equal to the input and emits exactly one `nothing-to-say` event.

**Validates: Requirements 4.3, 6.7**

### Property 9: The log only ever grows by appending, in request order

For any sequence of `ComposerInput`s applied in order from the initial state, `log` at every step is a prefix-extension of `log` at the previous step (never reordered, never mutated, never shortened), and the final `log` lists every successful speak request's trimmed text in the order the requests occurred.

**Validates: Requirements 4.4, 6.8**

### Property 10: Clear empties the message without touching the log

For any `ComposerState`, applying a confirmed clear yields `message === ""` and a `log` deep-equal to the input's `log`.

**Validates: Requirements 4.5**

### Property 11: Alarm and long-hold never change the message

For any `ComposerState`, applying `cmd:alarm` or a `long-hold` output leaves `message`, `log` and `tape` all unchanged; `cmd:alarm` additionally emits exactly one `alarm-requested` event and `long-hold` emits no event.

**Validates: Requirements 5.1, 5.4**

### Property 12: Rejected sequences are recorded, never applied

For any `ComposerState` and any `rejected` output carrying sequence `s`, applying it leaves `message` unchanged and appends exactly one struck-through `TapeEntry` carrying `s` to `tape`.

**Validates: Requirements 5.3**

### Property 13: The Composer never throws and always returns a valid state

For any sequence of `ComposerInput`s, including adversarial orderings (e.g. `cmd:speak` with no prior characters, repeated `cmd:delete-word` on an empty message, `rejected` immediately after `cmd:alarm`), `composerReduce` never throws, and every resulting `ComposerState` satisfies Properties 3 and 4 and has `log.length` and `tape.length` that never decrease except through a defined clear.

**Validates: Requirements 6.2**

### Property 14: Speech chunking never exceeds the limit and preserves words

For any non-empty string and any `maxLength` ≥ 1, every chunk returned by `chunkForSpeech` has length at most `maxLength`, concatenating the chunks with single spaces (collapsing any boundary whitespace) reproduces the normalised input, and no chunk boundary falls inside a word.

**Validates: Requirements 7.3**

### Property 15: Malformed settings always sanitise to valid defaults

For any arbitrary JSON-like value (including wrong types, out-of-range numbers, missing fields, and extra fields), `sanitiseSettings` returns a `ComposeSettings` whose `soundMode` is one of `"tone" | "sounder" | "off"`, whose `keyingMode` is one of `"one-switch" | "two-switch"`, whose `textScale` is within `[0.5, 2.0]`, and whose `voiceURI` is either `null` or the string that was validly present in the input; any field that was missing or invalid falls back to that field's documented default.

**Validates: Requirements 11.1, 11.4**

### Property 16: Hold meter zones agree with the classifier

For any `EffectiveTiming` and any non-negative elapsed duration, `holdMeterZone(elapsed, timing).zone` equals the zone implied by `classifyPress(elapsed, timing)` (`"dot"` ↦ `dot` zone while elapsed is below the dash boundary, `"dash"` ↦ `dash` zone, `"long-hold"` ↦ `menu` zone), and `fraction` is non-decreasing in `elapsed` and always within `[0, 1]`.

**Validates: Requirements 14.1, 14.3, 14.4**

### Property 17: The tape window keeps exactly what is recent

For any list of `TapeEntry` timestamps and any `now`, `visibleTapeEntries(entries, now, 8000)` returns, in original order, exactly the entries whose timestamp is within 8000 ms of and not after `now`, and no others.

**Validates: Requirements 15.4**

### Property 18: The lit tree path matches the codec table for every code

For every code in the engine's codec table (every letter, digit and punctuation entry reachable through `encode`), `litPath` applied to that code's element sequence equals the root-to-leaf path obtained by walking dot-left/dash-right for each element of that sequence, and `isPrefixOfAnyCode` is true for every non-empty prefix of that sequence.

**Validates: Requirements 16.4, 16.6, 16.7**

### Property 19: The Action_Menu list matches the registry, ordered and extensible

For any list of `MenuItem`s with arbitrary (including duplicate) `order` values, `buildMenuItems` returns a list containing exactly those items, sorted by `order` (ties broken by input order), and appending one more item to the registry and calling `buildMenuItems` again inserts it at its order position without altering the relative order of the others.

**Validates: Requirements 18.3, 18.4**

### Property 20: The pronoun I is always capitalised

For any message built from words that include "i", "i'm", "i'll", "i've", "i'd", the incomplete forms "i'", "i'l" and "i'v", and look-alikes such as "it", "is", "hi", "ill", "pi", "i2" and "i'x", in any case, joined by single spaces and optionally followed by ".", ",", "?" or "!", `sentenceCase` writes every Pronoun_I as "I" (including a lone "i" at the end of the message) and writes every other "i" in lower case unless it starts the message or a sentence. Appending a letter or digit after a trailing lone "i" makes that "i" lower case unless it starts the message or a sentence.

**Validates: Requirements 1.9, 1.10, 1.11, 6.9**

### Property 21: Sentence case is idempotent, case-blind and stable on completed words

For any string `m`, `sentenceCase(sentenceCase(m)) === sentenceCase(m)`, `sentenceCase(m) === sentenceCase(m.toLowerCase())` and `sentenceCase(m).toLowerCase() === m.toLowerCase()`. For any string `p` that is empty or ends with a Word_Boundary character, and any string `s`, `sentenceCase(p + s)` starts with `sentenceCase(p)`.

**Validates: Requirements 6.10, 6.11**

## Error Handling

- **No `speechSynthesis` / no voices.** `createSpeaker` degrades to `isAvailable() === false` rather than throwing; the Compose_Screen reads that flag and shows the Requirement 7.7 explanation. No error is thrown or logged to the console for this expected condition.
- **No `AudioContext`.** `createSoundService`'s `factory` may return `null` (construction throws in some locked-down environments); the service catches that once at creation and every `play*`/`ensureRunning` call becomes a no-op, per Requirement 8.7. Visual cues are driven independently by the controller's event dispatch, not gated on sound succeeding, so they never disappear when audio fails.
- **Malformed persisted settings.** Handled by `sanitiseSettings` (Property 15) inside the `persist` middleware's `merge`, so a corrupted `localStorage` value never throws during store creation and never produces an out-of-range field; this mirrors how `clampTimingConfig` already protects the engine from an invalid `TimingConfig`.
- **Unmatched engine sequences.** `decode`'s `no-match` already becomes a `rejected` `KeyerOutput` inside `keyer.ts`; the Composer's only job is to record it on the tape (Property 12) and never to guess a character, so a mis-keyed sequence can never corrupt the Message.
- **Reducer totality.** Both `composerReduce` and the engine's `keyerReduce`/`scanReduce` are exhaustive `switch` statements over closed union types (no `default` catch-alls), so a missing case is a TypeScript compile error, not a runtime throw — this is how Property 13 is expected to hold rather than merely tested into holding.
- **Hub lifecycle.** `hub.stop()` is always called from the controller's effect cleanup, which the `SwitchHub` itself guarantees flushes any press in flight as an `up` (see `hub.ts`'s `flush`), so leaving the Compose screen mid-press cannot leave a switch "stuck down" for the next screen.

## Testing Strategy

**Property tests** (`src/compose/composer.property.test.ts`, `src/speech/chunk.property.test.ts`, `src/state/settings-store.property.test.ts`, `src/ui/compose/hold-meter.property.test.ts`, `src/ui/compose/tape-window.property.test.ts`, `src/ui/compose/tree-paths.property.test.ts`, `src/ui/compose/menu-registry.property.test.ts`) implement Properties 1–19 above using **fast-check** (already a dev dependency), each run with `{ numRuns: 100 }` or higher, and each test tagged in a comment:
`// Feature: compose-screen, Property N: <property text>`.
Properties 20 and 21 (the pronoun-I follow-up) go in `src/compose/sentence-case.property.test.ts`, with example tests in `src/compose/composer.test.ts`. The updated `oracleSentenceCase` keeps Property 3 checking the Pronoun_I rule inside arbitrary input streams.
A property that fails is kept as a regression unit test with its shrunk counter-example, per `tech.md` and Requirement 22.3, and the code is fixed rather than the property weakened.

**Unit tests** (`*.test.ts` next to each module) cover the concrete examples the properties don't: the exact initial `ComposerState` (Requirement 1.1), the five core `MenuItem`s in their fixed order (Requirement 18.2), the Confirmation_Step's two-step flow for Clear message (18.10–18.12), `createFakeSpeaker`'s call-ordering contract (`cancel()` before every `speak()`, Requirement 7.2), the Welcome → Compose first-press transition (Requirement 12), and the Compose_Controller's tick-scheduling behaviour using a fake `Clock`/`Scheduler` (Requirement 9.5/9.6, 21.4) — a small number of representative scenarios rather than broad coverage, since the underlying `keyerReduce`/`scanReduce`/`classifyPress` behaviour already has its own property suite in the morse-engine spec and is not re-verified here.

**Component tests** (`*.test.tsx`, Vitest + Testing Library conventions already implied by the `@vitejs/plugin-react` + `jsdom` setup in `vitest.config.ts`) cover rendering-only requirements not suited to PBT: Brass_Key sizing and ARIA label (13), Hold_Meter/Letter_Pause_Ring visuals and reduced-motion stepping (14.2, 14.5–14.8), Tape glide vs. step transitions (15.1–15.3, 15.5–15.7), Morse_Tree SVG structure and accessible name (16.1–16.3, 16.5, 16.8–16.10), screen layout and copy (17), and Action_Menu rendering, wrap-around and live-region announcements (18.1, 18.5–18.9, 18.11, 18.13–18.15) — one example per requirement is enough because none of these vary meaningfully with generated input.

**End-to-end tests** (`tests/e2e/compose.spec.ts`, Playwright + `@axe-core/playwright`, both already dev dependencies) drive the running app with only `Space` `keydown`/`keyup` against a Fake_Clock and an init-script-installed fake `speechSynthesis`, covering Requirement 21.5–21.10 directly: keying "HI" end to end, opening the menu and speaking, deleting with the `.-.-` code, scanning and closing the menu, and an axe scan with the menu both closed and open.

Per Requirement 21.11/21.12 and `tech.md`'s testing rules, no existing test or property (including the ones already proven for `src/engine` in the morse-engine spec) is weakened or deleted to make a task in this spec pass; `npm run check` and `npm run test:e2e` must both be green when the spec is complete.
