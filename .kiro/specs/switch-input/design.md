# Design Document: Switch Input Layer

## Overview

The switch input layer lives in `src/input/`. It turns browser events from the keyboard, pointer devices and gamepads into one stream of `SwitchEvent` values, each a `down` or an `up`. It knows nothing about Morse: it does not classify presses and does not filter by minimum press (the engine does both, downstream). It implements the "never lose the switch" rule of `one-switch.md`: key auto-repeat is ignored, a press cannot get stuck when the window loses focus, the tab is hidden or the pointer is cancelled, and exactly one press is in flight at a time, regardless of how many sources are enabled.

Every module takes its clock, its scheduler and its browser event targets as parameters. No module reads `Date.now()`, `performance.now()`, `setTimeout`, `setInterval`, `requestAnimationFrame`, `window`, `document` or `navigator` directly; a single `createBrowserEnvironment()` factory builds the real versions of these for `src/app/` to pass in, and tests pass fakes instead.

| Module | File | Responsibility |
|---|---|---|
| Types | `types.ts` | `SwitchEvent`, `SwitchId`, `SwitchSource`, injected interfaces, config types |
| Environment | `browser-environment.ts` | `createBrowserEnvironment()`: the only module that reads browser globals |
| Keyboard source | `keyboard-source.ts` | `keydown`/`keyup` → `SwitchEvent` |
| Pointer source | `pointer-source.ts` | Pointer Events on a `data-switch-target` → `SwitchEvent` |
| Gamepad source | `gamepad-source.ts` | Per-frame gamepad polling → `SwitchEvent` |
| Switch hub | `hub.ts` | Merges enabled sources into one well-formed stream; one press in flight; first-source memory |
| Public API | `index.ts` | Named re-exports |

No new runtime dependency is added. `fast-check` is already a dev dependency and is used only by the property tests.

---

## Architecture

```mermaid
flowchart TD
    subgraph Browser
        KB["keydown / keyup"]
        PT["pointerdown / pointerup / pointercancel / lostpointercapture"]
        GP["Gamepad API (polled)"]
        WIN["window: blur"]
        DOC["document: visibilitychange"]
        GPC["gamepadconnected / gamepaddisconnected"]
    end

    ENV["createBrowserEnvironment()"] -. "Clock, Scheduler, EventTargets, GamepadProvider" .-> KS
    ENV -.-> PS
    ENV -.-> GS
    ENV -.-> HUB

    KB --> KS[keyboard-source.ts]
    PT --> PS[pointer-source.ts]
    GP --> GS[gamepad-source.ts]
    GPC --> GS

    KS -- "push(event)" --> HUB[hub.ts]
    PS -- "push(event)" --> HUB
    GS -- "push(event)" --> HUB
    WIN -- "blur" --> HUB
    DOC -- "visibilitychange" --> HUB

    HUB -- "Sink: SwitchEvent" --> OUT["caller (compose layer, outside this spec)"]
```

Dependencies inside the layer:

- `types.ts` depends on nothing.
- `browser-environment.ts` depends on `types.ts` only, and is the only module touching real browser globals.
- `keyboard-source.ts`, `pointer-source.ts` and `gamepad-source.ts` depend on `types.ts` and take their Event_Target(s), Clock and (for gamepad) Scheduler and Gamepad_Provider as parameters. None depends on the hub or on each other.
- `hub.ts` depends on `types.ts` and on the three sources only through their factory functions; it owns their lifecycle (start/stop) and listens to the window and document targets directly for blur and visibility changes.
- `index.ts` re-exports the public surface as named exports.

The caller (the compose layer, outside this spec) builds one hub per app instance, enables the sources it wants, and subscribes a `Sink` that forwards each `SwitchEvent` into the keyer. No module here imports the engine, React or anything outside `src/input/`.

---

## Components and Interfaces

### 1. Types (`types.ts`)

```typescript
export type SwitchId = "primary" | "dot" | "dash";
export type SwitchSource = "keyboard" | "pointer" | "gamepad" | "blink";
export type ReleaseCause = "window-blur" | "tab-hide" | "pointer-cancel";

export interface SwitchEvent {
  type: "down" | "up";
  switchId: SwitchId;
  source: SwitchSource;
  timestamp: number;
}

export type Sink = (event: SwitchEvent) => void;

export interface Clock {
  now(): number;
}

export interface Scheduler {
  /** Registers a callback to run once on the next animation frame; returns a cancel function. */
  requestFrame(callback: () => void): () => void;
}

export interface EventTarget_ {
  addEventListener(type: string, listener: (event: unknown) => void, options?: { capture?: boolean }): void;
  removeEventListener(type: string, listener: (event: unknown) => void, options?: { capture?: boolean }): void;
}

export interface DocumentTarget extends EventTarget_ {
  readonly visibilityState: "visible" | "hidden";
}

export interface GamepadButtonSnapshot {
  pressed: boolean;
}

export interface GamepadSnapshot {
  index: number;
  connected: boolean;
  buttons: readonly GamepadButtonSnapshot[];
}

export type GamepadProvider = () => readonly GamepadSnapshot[];

export interface KeyboardConfig {
  primaryKey: string;
  dotKey: string;
  dashKey: string;
}

export interface GamepadConfig {
  /** Button indices to treat as switches in one-switch mode, or undefined/empty for "any button". */
  buttons?: readonly number[];
  /** Button indices mapped to the dot switch in two-switch mode. */
  dotButtons?: readonly number[];
  /** Button indices mapped to the dash switch in two-switch mode. */
  dashButtons?: readonly number[];
}

export type SwitchingMode = "one-switch" | "two-switch";

export const defaultKeyboardConfig: KeyboardConfig = {
  primaryKey: "Space",
  dotKey: "KeyF",
  dashKey: "KeyJ",
};

export const defaultGamepadConfig: GamepadConfig = {};
```

Design decisions:

- `SwitchEvent` replaces the existing `kind`-based shape in `src/input/types.ts`. Nothing outside `src/input/` imports the old shape (confirmed: `src/input/index.ts` is the only re-export, and `grep` for `SwitchEventKind` finds no other reference), so the rename is a clean break rather than a migration.
- `EventTarget_` is named with a trailing underscore only to avoid shadowing the DOM lib's global `EventTarget` type while keeping the name readable; a short doc comment next to it explains the choice. This is the one spot `tech.md`'s "no `any` without a comment" rule brushes against a naming, not a typing, concern.
- `ReleaseCause` is a named union, not a string literal inline, because both the hub's public accessor and the property tests refer to it by name.
- `GamepadConfig` carries three optional fields instead of a discriminated union keyed by mode, because the hub keeps one gamepad config across mode switches (Requirement 9.1) and re-reads whichever fields the current mode needs.

### 2. Browser environment (`browser-environment.ts`)

```typescript
export function createBrowserEnvironment(): {
  clock: Clock;
  scheduler: Scheduler;
  windowTarget: EventTarget_;
  documentTarget: DocumentTarget;
  gamepadEventTarget: EventTarget_;
  gamepadProvider: GamepadProvider;
}
```

Implementation notes (not exported): `clock.now()` calls `performance.now()`; `scheduler.requestFrame` wraps `window.requestAnimationFrame`/`cancelAnimationFrame`; `windowTarget` and `gamepadEventTarget` wrap `window`; `documentTarget` wraps `document` and exposes `document.visibilityState`; `gamepadProvider` wraps `navigator.getGamepads()`, mapping `null` slots out and normalising `connected`/`buttons[].pressed`.

This is the only module in `src/input/` that references `performance`, `window`, `document`, `navigator` or `requestAnimationFrame`. Requirement 12.6's `browser-environment.test.ts` statically confirms this by scanning the other module source files for those identifiers.

### 3. Keyboard source (`keyboard-source.ts`)

```typescript
export interface KeyboardSource {
  start(): void;
  stop(): void;
  setMode(mode: SwitchingMode): void;
  setConfig(config: KeyboardConfig): void; // throws if dotKey === dashKey (two-switch) or on any duplicate
}

export function createKeyboardSource(
  target: EventTarget_,
  clock: Clock,
  sink: Sink,
  options?: { mode?: SwitchingMode; config?: KeyboardConfig }
): KeyboardSource
```

Internal state: the current `mode`, the current `config`, and at most one in-progress key `code` (the key currently "down" as far as this source is concerned — not to be confused with the hub's Press_In_Flight, which is cross-source).

- On `keydown`: if the event's target is editable (`input`, `textarea`, `select`, or any element where `closest("[contenteditable], [contenteditable=\"true\"]")` matches), do nothing. Otherwise, resolve the matching `SwitchId` from `code` against the current mode and config; if none matches, do nothing. If a match exists, call `preventDefault()` always (even on repeat), and if `repeat` is true, stop. Otherwise emit `{ type: "down", switchId, source: "keyboard", timestamp: clock.now() }` and record the in-progress key.
- On `keyup`: same editable-target and match checks (match checks the key that is ending, not necessarily the one currently tracked, since `keyup` must still clear state even after a config change). If matched, call `preventDefault()` and, if this key was the in-progress key, emit `up` and clear it.
- `setConfig(next)`: validate first (`primaryKey`/`dotKey`/`dashKey` — the two relevant to the current mode, plus the pair always checked — must be pairwise distinct; the four relevant to either mode are in fact always checked, so a later mode switch can never find a reused config invalid). If invalid, throw `Error` and leave `config` unchanged. If valid and a key is currently in progress, emit its `up` using the *old* config's switchId before swapping to the new config (Requirement 3.10). Only after that does the source start matching against the new config.
- `setMode(next)`: same flush-then-swap pattern as `setConfig`, since changing mode changes which keys map to which `SwitchId`.
- `start()`/`stop()` add/remove the `keydown`/`keyup` listeners on `target`; calling `start()` twice without an intervening `stop()` is a no-op the second time (a boolean `started` flag guards it).

### 4. Pointer source (`pointer-source.ts`)

```typescript
export interface PointerSource {
  start(): void;
  stop(): void;
}

export function createPointerSource(
  windowTarget: EventTarget_,
  clock: Clock,
  sink: Sink
): PointerSource

export function switchTargetProps(switchId?: "dot" | "dash"): {
  "data-switch-target": "true";
  "data-switch-id"?: "dot" | "dash";
  style: { touchAction: "none"; userSelect: "none" };
}
```

The source listens on the window target (capture phase) for `pointerdown`, `pointerup`, `pointercancel`, `lostpointercapture`, `contextmenu`, `selectstart` and `dragstart`, rather than on each switch target individually, because `data-switch-target` elements are created and destroyed by the UI across screens; listening at the window avoids re-binding on every mount. Each handler first walks `event.target` up with `closest("[data-switch-target]")` (via a small DOM-free helper that accepts an object exposing `closest`, so the source still never touches `document` directly — the element is reached only through the event) and does nothing if no such ancestor exists.

- `pointerdown`: ignore if a pointer press is already in progress (tracked by `pointerId`). Ignore if `pointerType === "mouse"` and `button !== 0`. Otherwise call `event.preventDefault()`, attempt `target.setPointerCapture(event.pointerId)` (swallow any thrown error — Requirement 4.12), record the `pointerId`, resolve `switchId` from the target's `data-switch-id` attribute (`"dot"`/`"dash"`, else `"primary"`), and emit `down`.
- `pointerup`: if `event.pointerId` matches the in-progress pointer, emit `up` with the recorded `switchId` and clear state. Otherwise ignore.
- `pointercancel` / `lostpointercapture`: if `event.pointerId` matches, emit `up` and clear state; the hub (not this source) is responsible for attaching the `"pointer-cancel"` release cause, since release-cause bookkeeping is hub-level state shared across all forced releases (Requirement 7).
- `contextmenu`, `selectstart`, `dragstart` on a switch target: `preventDefault()` only, no `SwitchEvent`.
- `switchTargetProps` is a pure helper so the UI (outside this spec) marks an element with one spread: `<div {...switchTargetProps()} />` or `<div {...switchTargetProps("dot")} />`. The returned `style` fields mirror the design tokens in `src/ui/theme.css`; the helper exists so every call site gets both the attribute and the CSS without repeating either.

### 5. Gamepad source (`gamepad-source.ts`)

```typescript
export interface GamepadSource {
  start(): void;
  stop(): void;
  setMode(mode: SwitchingMode): void;
  setConfig(config: GamepadConfig): void;
}

export function createGamepadSource(
  gamepadEventTarget: EventTarget_,
  scheduler: Scheduler,
  clock: Clock,
  gamepadProvider: GamepadProvider,
  sink: Sink,
  options?: { mode?: SwitchingMode; config?: GamepadConfig }
): GamepadSource
```

Internal state: current `mode`, current `config`, the last poll's per-gamepad pressed-button sets (keyed by gamepad `index`), and at most one in-progress press (`gamepadIndex`, `buttonIndex`).

- `start()` requests one frame callback; each callback re-registers itself for the next frame before returning, so polling continues until `stop()`. `stop()` cancels the pending registration and clears the `started` flag; calling `start()` twice without `stop()` registers only one chain (guarded the same way as the keyboard source).
- On a `gamepadconnected`/`gamepaddisconnected` event: re-read `gamepadProvider()` immediately and replace the stored per-gamepad pressed-button sets with the buttons pressed *right now*, so a button already held at connection time is baseline and does not fire a `down` — only a later release-then-press does.
- Each frame callback calls `gamepadProvider()`. If it throws, treat the result as `[]` (no gamepads) for this frame and still re-register the next frame (Requirement 5.12). For each gamepad snapshot with `connected !== false`:
  - Build the set of button indices currently `pressed`.
  - If a press is in progress on this gamepad and its button is no longer pressed, emit `up` and clear the in-progress state.
  - If no press is in progress (globally, across all gamepads — only one at a time), scan for a button index that is pressed now and was not pressed in that gamepad's last-seen set, and is a valid switch under the current config (`buttons` list, or any button if the list is empty/absent, for one-switch; `dotButtons`/`dashButtons` for two-switch). On the first such index found, emit `down` with the corresponding `SwitchId` and record the in-progress state.
  - Store the current pressed-button set as that gamepad's last-seen set, regardless of whether a press is in progress, so later presses on other buttons are correctly recognised as new transitions.
  - If a gamepad holding the in-progress press is now `connected === false` or absent from the snapshot list entirely, emit `up` and clear the in-progress state (Requirement 5.9).
- `setMode`/`setConfig` swap state for the next poll; neither needs a flush-in-flight step because a gamepad press in progress keeps resolving against the *button index*, not the `SwitchId` mapping, until it ends — the `SwitchId` of an already-started press does not change retroactively. (This differs from the keyboard source, where `setConfig`/`setMode` must flush, because the keyboard source identifies an in-progress press by key `code`, and a code can stop being configured entirely; a gamepad press in progress is tracked by the pair of indices and always resolves to `up` on release regardless of reconfiguration.)

### 6. Switch hub (`hub.ts`)

```typescript
export interface SwitchHub {
  start(): void;
  stop(): void;
  push(event: SwitchEvent): void; // entry point for all sources, including future "blink"
  subscribe(sink: Sink): () => void;
  getEnabledSources(): ReadonlySet<SwitchSource>;
  setEnabledSources(sources: ReadonlySet<SwitchSource>): void;
  onEnabledChange(listener: (sources: ReadonlySet<SwitchSource>) => void): () => void;
  getFirstSource(): SwitchSource | null;
  resetFirstSource(): void;
  onFirstSource(listener: (source: SwitchSource) => void): () => void;
  getReleaseCause(): ReleaseCause | null;
  setSwitchingMode(mode: SwitchingMode): void;
  setKeyboardConfig(config: KeyboardConfig): void;
  setGamepadConfig(config: GamepadConfig): void;
}

export function createSwitchHub(
  env: {
    windowTarget: EventTarget_;
    documentTarget: DocumentTarget;
    gamepadEventTarget: EventTarget_;
    clock: Clock;
    scheduler: Scheduler;
    gamepadProvider: GamepadProvider;
  },
  options?: { enabledSources?: ReadonlySet<SwitchSource> }
): SwitchHub
```

Internal state: `pressInFlight: { switchId, source } | null`, `lastEmittedTimestamp`, `enabledSources`, `firstSource`, `releaseCause`, the three source instances (created eagerly but started/stopped as their membership in `enabledSources` changes), and listener lists for `onFirstSource`/`onEnabledChange`/the general `Sink` subscribers.

- **Construction**: builds `createKeyboardSource`, `createPointerSource` and `createGamepadSource`, each with `push` (below) as its `sink`, and starts only the ones in `enabledSources` (default: keyboard, pointer, gamepad — `"blink"` is accepted in the enabled set and delivered through `push`, but this spec creates no blink source; a later spec constructs one and calls `push` directly).
- **`push(event)`** is the single funnel every source (present and future) calls into:
  1. Compute `timestamp = max(event.timestamp, lastEmittedTimestamp)`.
  2. If `event.type === "down"`: if `pressInFlight` is already set, drop the event. Otherwise set `pressInFlight = { switchId: event.switchId, source: event.source }`, update `lastEmittedTimestamp`, and synchronously call every subscribed `Sink` with `{ ...event, timestamp }`. If `firstSource === null`, set it now and notify `onFirstSource` listeners exactly once, after the `Sink` calls.
  3. If `event.type === "up"`: if `pressInFlight` is null, or its `switchId`/`source` do not match the stored pair, drop the event. Otherwise clear `pressInFlight`, update `lastEmittedTimestamp`, and synchronously call every subscribed `Sink` with `{ ...event, timestamp }`.
  4. `push` never schedules work; every branch above either returns immediately or finishes its `Sink` calls before returning, satisfying Requirement 6.9.
- **`windowTarget` listener for `blur`**: if `pressInFlight` exists, set `releaseCause = "window-blur"`, then call `push({ type: "up", switchId: pressInFlight.switchId, source: pressInFlight.source, timestamp: clock.now() })`. If no press is in flight, do nothing (Requirement 7.4).
- **`documentTarget` listener for `visibilitychange`**: same pattern, gated on `documentTarget.visibilityState === "hidden"`, with `releaseCause = "tab-hide"`.
- **Pointer cancel attribution**: the hub cannot distinguish a `pointercancel`-caused `up` from an ordinary `pointerup` once it arrives through `push`, since both are plain `SwitchEvent`s. The pointer source therefore calls a second, non-`Sink` callback — `onPointerCancel` — passed alongside `sink` at construction, purely to let the hub set `releaseCause = "pointer-cancel"` immediately before the matching `push({ type: "up", ... })` call that the pointer source makes right after. This keeps `SwitchEvent` itself free of hub-only bookkeeping fields.
- **`setEnabledSources(next)`**: for any source being disabled that currently holds the `pressInFlight` (by `source` field), `push` a synthetic `up` for it first (constructed from the stored `pressInFlight` and `clock.now()`), then stop that source; for any source newly enabled, start it. Always notify `onEnabledChange` listeners with `next` once applied.
- **`setSwitchingMode(mode)`**: if `pressInFlight` exists, `push` its `up` first (using `clock.now()`), then forward the mode to the keyboard and gamepad sources.
- **`setKeyboardConfig`/`setGamepadConfig`**: forward to the matching source, which validates and throws before mutating anything (Requirement 9.3); the hub does not catch the error, so it propagates to the caller with the previous configuration intact.
- **`stop()`**: flushes an `up` for any `pressInFlight` exactly like `setEnabledSources` disabling everything, then stops every source and removes the `blur`/`visibilitychange` listeners.

Design decisions:

- **One funnel, `push`.** Every source — keyboard, pointer, gamepad, and later blink — calls the same `push(event)`. This is what lets Requirement 8.9 hold for free: the blink spec adds a fourth source module that calls `hub.push(...)`, and every hub property (single flight, well-formed stream, disabled-source silence) already quantifies over "any source", not an enumerated list.
- **Timestamps clamped at the hub, not the sources.** A source's own clock read is always correct at the moment it reads it, but merging three independently-polled/event-driven sources can still produce an apparent decrease at the hub boundary (e.g. a gamepad frame callback and a keyboard event interleaving). Clamping once, centrally, is simpler than asking every source to coordinate.
- **Release cause is hub state, not part of `SwitchEvent`.** An `up` that ends a press looks identical whether it was a physical release or a forced one; keeping the cause out of the event type keeps Requirement 1.1's shape exact and matches how the UI consumes it (a side-channel explanation, not a per-event field).
- **Why second-source presses do not even need app logic to stay silent.** Because `pressInFlight` is tracked by `(switchId, source)` and a `down` from any source is dropped outright whenever one is already in flight, two devices pressed in overlapping windows can never both contribute to the visible stream — this is the direct mechanism behind Requirement 10.4 ("every flow completable from any single enabled source") and Property 4 below.

### 7. Public API (`index.ts`)

Types: `SwitchEvent`, `SwitchId`, `SwitchSource`, `ReleaseCause`, `Sink`, `Clock`, `Scheduler`, `EventTarget_`, `DocumentTarget`, `GamepadButtonSnapshot`, `GamepadSnapshot`, `GamepadProvider`, `KeyboardConfig`, `GamepadConfig`, `SwitchingMode`, `SwitchHub`, `KeyboardSource`, `PointerSource`, `GamepadSource`.

Values: `defaultKeyboardConfig`, `defaultGamepadConfig`, `createBrowserEnvironment`, `createKeyboardSource`, `createPointerSource`, `createGamepadSource`, `switchTargetProps`, `createSwitchHub`.

---

## Data Models

| Type | Fields |
|---|---|
| `SwitchEvent` | `type` (`down`, `up`), `switchId`, `source`, `timestamp` |
| `KeyboardConfig` | `primaryKey`, `dotKey`, `dashKey` |
| `GamepadConfig` | `buttons?`, `dotButtons?`, `dashButtons?` |
| Hub internal: press in flight | `switchId`, `source` |
| Hub internal: enabled sources | `ReadonlySet<SwitchSource>` |
| Hub internal: first source | `SwitchSource \| null` |
| Hub internal: release cause | `ReleaseCause \| null` |
| Keyboard source internal | `mode`, `config`, in-progress key `code \| null` |
| Pointer source internal | in-progress `pointerId \| null`, its resolved `switchId` |
| Gamepad source internal | `mode`, `config`, per-gamepad last-seen pressed-button sets, in-progress `(gamepadIndex, buttonIndex) \| null` |

All public state (`SwitchEvent`, configs) is plain and serialisable. Internal source and hub state is mutable by design (these are stateful browser-event adapters, not engine reducers), but never exposed by reference — every accessor (`getFirstSource`, `getEnabledSources`, `getReleaseCause`) returns a value or a fresh `ReadonlySet`/copy.

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

The five properties below are the ones Requirement 11 names explicitly; the prework also found several narrower, source-specific behaviors (`preventDefault` discipline, `setPointerCapture`, editable-target suppression, config validation, first-source memory, enabled-source round trips) that are better exercised as a mix of additional property tests local to each source file and the example-based tests of Requirement 12 — they are called out in the Testing Strategy table below rather than renumbered here, since Requirement 11 fixes the numbering of the hub-level properties at five.

### Property 1: Well-formed stream

*For all* interleavings of raw key, pointer, gamepad, window-blur and visibility-change events with non-decreasing timestamps, across any subset of enabled sources, the Switch_Hub emits a stream that strictly alternates `down`, `up`, `down`, `up`, starting with `down` (or is empty), has non-decreasing timestamps, and every `up` carries the same `switchId` and `source` as the `down` immediately before it.

**Validates: Requirements 1.4, 3.3, 3.4, 4.1, 4.3, 5.2, 5.3, 6.1, 6.8**

### Property 2: No stuck press

*For all* event streams that contain a window-blur event, a tab-hide event, or a `pointercancel`/`lostpointercapture` event, immediately after that event the Switch_Hub has no Press_In_Flight, the emitted stream to that point ends with an `up` or is empty, and `getReleaseCause()` reflects that event's cause (`"window-blur"`, `"tab-hide"` or `"pointer-cancel"`). *For all* event streams where no such event occurs and no Press_In_Flight ever existed at the point one of these events arrives, the Switch_Hub emits nothing for it.

**Validates: Requirements 4.4, 7.1, 7.2, 7.3, 7.4, 7.8**

### Property 3: Auto-repeat immunity

*For all* event streams, inserting any number of `keydown` events with `repeat` true after a non-repeat `keydown` of the same key and before its matching `keyup` does not change the Switch_Hub's output, and a fresh non-repeat `keydown` of that key after a forced `up` starts a genuinely new press rather than being treated as a continuation.

**Validates: Requirements 3.7, 7.6, 7.7**

### Property 4: Single flight

*For all* event streams, across any combination of enabled sources, the number of `down` events emitted so far minus the number of `up` events emitted so far is always 0 or 1, and a `down` arriving from any source while a press from any other source is in flight is dropped.

**Validates: Requirements 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 10.4**

### Property 5: Disabled sources are silent

*For all* event streams and *for all* choices of enabled source set, the Switch_Hub emits no `SwitchEvent` whose source is not enabled at the time of emission, other than the `up` that ends a press begun while its source was still enabled (including the `up` the hub itself flushes when a source is disabled mid-press).

**Validates: Requirements 6.10, 7.5**

---

## Error Handling

The layer touches real browser APIs, so unlike the pure engine it has a genuine (if narrow) error surface: a misbehaving `GamepadProvider` and a `setPointerCapture` that throws. Everywhere else, "error handling" means validating configuration before it is applied.

| Situation | Handling |
|---|---|
| `setPointerCapture` throws | Swallowed; the press continues and is still ended by `pointerup`/`pointercancel`/window-level forced release (Requirement 4.12) |
| `GamepadProvider` throws | Treated as "no gamepads this frame"; polling continues on the next frame (Requirement 5.12) |
| `GamepadProvider` returns a gamepad with `connected: false` | Treated as disconnected; any press it holds is force-ended (Requirement 5.11, 5.9) |
| Duplicate keys in a `KeyboardConfig` | `setConfig`/`setKeyboardConfig` throws a descriptive `Error`; previous config is kept (Requirement 3.11, 9.3) |
| Any other invalid config passed to `setKeyboardConfig`/`setGamepadConfig` | Throws before mutating state (Requirement 9.3) |
| `down` while a press is already in flight | Dropped, not an error — this is normal multi-source operation (Requirement 6.4) |
| `up` with no matching Press_In_Flight | Dropped, not an error — covers stray physical releases after a forced `up` (Requirement 6.6, 7.6) |
| `blur`/`visibilitychange` with no press in flight | No-op (Requirement 7.4) |
| Key event on an editable target | Ignored entirely, no `preventDefault` (Requirement 3.12) |
| Unconfigured key, or pointer event with no `data-switch-target` ancestor | No `SwitchEvent`, no `preventDefault` (Requirement 3.8) |
| `start()` called twice without `stop()` | Second call is a no-op; listeners are added once (Requirement 2.5) |

---

## Testing Strategy

**Property tests** (`*.property.test.ts`, fast-check, minimum 100 iterations, fake `Clock` and fake `EventTarget_`/`DocumentTarget`/`GamepadProvider` throughout — never real time):

| File | Covers |
|---|---|
| `hub.property.test.ts` | Properties 1–5 above, generating interleaved raw key/pointer/gamepad/blur/visibility events across randomly chosen enabled-source subsets |
| `keyboard-source.property.test.ts` | `preventDefault` called on every accepted key event and never on an unconfigured key or editable target (Requirements 3.5, 3.6, 3.8, 3.12); reconfiguration mid-press flushes an `up` under the old mapping before the new mapping takes effect (Requirement 3.9, 3.10); duplicate-key configs are rejected and leave the previous config in force (Requirement 3.11) |
| `pointer-source.property.test.ts` | `setPointerCapture` called with the triggering `pointerId` on every accepted `pointerdown` (Requirement 4.2); `switchId` resolution from `data-switch-id` across `"dot"`, `"dash"` and absent (Requirement 4.5); second-pointer rejection while one is active (Requirement 4.6); acceptance across `pointerType` values and the mouse-button-0 rule (Requirement 4.10, 4.11) |
| `gamepad-source.property.test.ts` | Button-whitelist acceptance (empty list = any button; non-empty list = only those indices) (Requirement 5.4, 5.5); `switchId` resolution across one-switch and two-switch configs (Requirement 5.6, 5.7); single-flight-within-gamepad-source across button indices (Requirement 5.8); forced `up` on disconnect while holding a press (Requirement 5.9); no spurious `down` for a button already held at `gamepadconnected` time (Requirement 5.10) |
| `hub.property.test.ts` (additional cases) | First-source memory: recorded once, exposed, notified once, reset round trip (Requirement 8.1–8.4); enabled-sources round trip and change notification (Requirement 8.5–8.7) |

Each counter-example a property test finds is kept as a permanent example-based regression test, named for the scenario it captures (e.g. "reconfiguring the dash key mid-press still ends the old press cleanly").

**Example tests** (`*.test.ts`, under jsdom unless noted, per Requirement 12):

| File | Covers |
|---|---|
| `keyboard-source.test.ts` | Default keys, two-switch keys, `preventDefault`, auto-repeat suppression, editable-target suppression, key reconfiguration — concrete DOM scenarios |
| `pointer-source.test.ts` | Pointer capture, `pointercancel`, `contextmenu`/`selectstart`/`dragstart` suppression, second-pointer rejection, `data-switch-id` — concrete DOM scenarios |
| `gamepad-source.test.ts` | Any-button default, configured buttons, connect, disconnect mid-press, provider failure, using a fake Scheduler and fake Gamepad_Provider (no jsdom dependency, since the Gamepad API itself is not DOM) |
| `hub.test.ts` | Second-down rejection across sources, forced release on blur/tab-hide/pointer-cancel, First_Source memory, enabled-source changes — concrete scenarios complementing the property tests |
| `browser-environment.test.ts` | Static source scan confirming no module other than `browser-environment.ts` references `Date.now`, `performance.now`, `setTimeout`, `setInterval`, `requestAnimationFrame`, `window` or `document` (Requirement 12.6); a smoke check that `createBrowserEnvironment()` returns the expected shape under jsdom |

`defaultKeyboardConfig` and `defaultGamepadConfig` values, and the `switchTargetProps()` helper's output for its three possible inputs, are covered by a handful of plain assertions inside `keyboard-source.test.ts`/`gamepad-source.test.ts`/`pointer-source.test.ts` rather than a dedicated file, since each is a small, fully enumerable surface.

The existing `tests/e2e/welcome.spec.ts` keeps passing unmodified; no existing test is weakened or deleted (Requirement 12.7). This spec adds no new end-to-end tests of its own, since the input layer has no screen of its own to drive — its Playwright coverage comes from later specs that build the compose screen on top of it.
