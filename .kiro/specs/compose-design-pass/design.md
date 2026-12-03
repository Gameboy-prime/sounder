# Design Document

## Overview

This is a visual and layout pass on the Compose screen and a small addition to Welcome. No keying, timing, classification, composer, speech, menu or scan behaviour changes. The work is almost entirely in `src/ui/compose/*.tsx`, `src/ui/compose/compose.css`, `src/ui/shared/WelcomeScreen.tsx` and `src/ui/theme.css`, plus one new pure module that replaces the Morse tree's hand-placed coordinates with a layout function that is provably free of overlap and clipping at any width from 320 to 1440 px.

Today the tree (`MorseTree.tsx`) computes node positions inline with fixed constants (`WIDTH = 360`, `NODE_RADIUS = 10`, fixed row steps). That is the root cause of the operator's complaint: at other widths and at the fourth row, nodes and labels clip or crowd. This design factors that math out into `tree-layout.ts`, a pure function of `(availableWidth, sequence) -> Layout`, tested by property-based tests across the full width range the requirements name (320–1440 px) and every sequence the keyer can produce (up to 9 elements, the longest command). `MorseTree.tsx` becomes a thin renderer over this layout.

The rest of the pass is CSS and markup: a slim header with status chips, a conversation log styled as a shrinking conversation, a message line that clips old lines instead of scrolling, a redrawn tape, hold meter and brass key, a non-covering action menu scrim, a two-column desktop layout, and a quiet Morse hint on Welcome. These are rendering changes with no interesting universal properties; they are covered by unit/snapshot-style tests and the existing accessibility and switch-path end-to-end suite, per Requirement 18.

### Settling the `LogEntry.timestamp` question

`src/compose/types.ts` defines `LogEntry.timestamp: number`, populated in `composer.ts` by the `timestamp` carried on the `cmd:speak` input. That value originates in `compose-controller.ts` from the injected `Clock.now()`, which in the browser (`createBrowserEnvironment` in `src/input/browser-environment.ts`) is `performance.now()` — monotonic milliseconds since page load, **not** wall-clock time. Formatting it "as hours and minutes" (Requirement 2.5) would show nonsense (e.g. "00:04" for four seconds after the page opened), and would break as soon as the page has been open more than 24 hours' worth of milliseconds in testing.

Decision: **`LogEntry.timestamp` stays exactly as it is — the monotonic clock value used everywhere else in the engine and compose layer for ordering, the tape window and animation.** It is not repurposed as wall-clock time, and the compose/engine layers keep reading time only from injected values, per the project's "time is injected" rule and Requirement 19.8.

A **second, UI-only field is added**: `LogEntry.spokenAt: number`, a wall-clock Unix-epoch millisecond value, set once, at the moment the message moves to the log. It is populated by the one place in the codebase that is explicitly allowed to read the real clock: a new `WallClock` interface (`now(): number`, backed by `Date.now()`), injected into `ComposeControllerDeps` exactly like `Clock` and `Scheduler` already are. The controller passes the current `wallClock.now()` alongside the existing `timestamp` when it builds the `cmd:speak` composer input; `composer.ts` stores both fields on the new `LogEntry` without reading any clock itself, preserving the "composer is a pure reducer, no clock" rule in `src/compose/types.ts`.

`ConversationLog.tsx` formats `entry.spokenAt` to `HH:MM` with a small pure helper (`formatClockTime`, co-located in `src/ui/compose/`, no React import, so it stays below `ui/` import rules). In tests, `wallClock` is a fake exactly like the existing `FakeClock`, so the property remains injectable and deterministic. This keeps the layering rule intact: `WallClock` is a second small interface alongside `Clock`, not a backdoor to `Date.now()` inside engine or compose logic — only the controller (which already sits at the boundary and owns `Clock`, `Scheduler`, `Speaker`, `SoundService`) touches it, and only to stamp a UI-display field.

## Architecture

```mermaid
flowchart LR
    subgraph engine
        codec[codec / keyer]
    end
    subgraph compose
        composer[composer.ts]
    end
    subgraph controller["ui/compose (controller)"]
        cc[compose-controller.ts]
        wc[WallClock]
    end
    subgraph pure["ui/compose (pure modules)"]
        tl[tree-layout.ts]
        tp[tree-paths.ts]
        fct[formatClockTime]
        hm[hold-meter.ts]
        tw[tape-window.ts]
    end
    subgraph views["ui/compose (React views)"]
        MT[MorseTree.tsx]
        CL[ConversationLog.tsx]
        ML[MessageLine.tsx]
        TP[Tape.tsx]
        HMv[HoldMeter.tsx]
        BK[BrassKey.tsx]
        AM[ActionMenu.tsx]
        CS[ComposeScreen.tsx]
    end

    codec --> composer --> cc
    wc --> cc
    cc --> CS
    tl --> MT
    tp --> MT
    fct --> CL
    hm --> HMv
    tw --> TP
    CS --> MT
    CS --> CL
    CS --> ML
    CS --> TP
    CS --> HMv
    CS --> BK
    CS --> AM
```

Dependencies still point one way: `tree-layout.ts` and `formatClockTime` import nothing from React or the DOM; `MorseTree.tsx` and `ConversationLog.tsx` import them and add markup. No change crosses `engine <- compose <- ui` the wrong way. `WallClock` lives beside `Clock` in `src/input/types.ts` conceptually but, because it is UI-display-only and not a switch concern, it is declared in `src/ui/compose/compose-controller.ts` and passed in through `ComposeControllerDeps`, the same place `Clock` already enters.

## Components and Interfaces

### `tree-layout.ts` (new, pure, `src/ui/compose/tree-layout.ts`)

```ts
export interface LayoutNode {
  readonly key: string;        // pathKey from tree-paths.ts
  readonly path: TreePath;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly strokeWidth: number;
  readonly fontSize: number;
}

export interface TreeLayout {
  readonly width: number;
  readonly height: number;
  readonly nodes: readonly LayoutNode[]; // includes the root, path = []
}

export function layoutTree(availableWidth: number, sequence: TreePath): TreeLayout;
```

Behaviour:

- Clamps `availableWidth` to `[320, 1440]` before laying out (so a caller handing it a transient 0-width during a resize degrades to the nearest bound instead of producing nonsense).
- Computes `visibleNodes(sequence)` from the existing `tree-paths.ts` (unchanged) and lays out the root plus those nodes.
- Base levels (1–4) sit in fixed rows scaled to `availableWidth`; node radius shrinks by level (`RADII_AT_REFERENCE = [17, 15, 13, 11]` at the 390 px reference width in Requirement 4.4, scaled proportionally with width within documented minimum/maximum bounds so radii never collapse to zero or overlap at 320 px, and never grow enough to overlap at 1440 px).
- Deep levels (5–9) extend below the lit base-level node in a zig-zag, clamped so every node (including half its stroke width) stays within `[0, width] x [0, height]`.
- `height` is fixed per the component's allotted box (Requirement 6.5: the deep level appearing/disappearing never changes the outer height); the function always returns the same `height` for a given `availableWidth` regardless of `sequence` depth, and fits the deepest possible layout (9 elements) within it.
- `fontSize` is derived from `radius` by a fixed, monotonic ratio, with a floor so that at `availableWidth = 360` the base-level fonts are at least 10 px (Requirement 4.5).
- Pure and deterministic: no `Date.now()`, no DOM reads, no module-level mutable layout cache keyed by anything other than its arguments.

`MorseTree.tsx` calls `layoutTree(measuredWidth, sequence)` (width comes from a `ResizeObserver`-backed hook already acceptable under the "no heavy work in input handlers" rule, since it runs outside press handling) instead of the current fixed `WIDTH`/`NODE_RADIUS` constants, and renders `layout.nodes` directly. All existing `data-testid`, `data-path`, `data-lit`, `data-next` attributes and the accessible description stay as they are — only the `cx`/`cy`/`r` and font-size values change source.

### `WallClock` and `formatClockTime` (new)

```ts
// compose-controller.ts
export interface WallClock {
  now(): number; // Unix epoch ms
}

// a new small pure module, e.g. src/ui/compose/clock-time.ts
export function formatClockTime(epochMs: number): string; // "HH:MM", 24-hour, zero-padded
```

`ComposeControllerDeps` gains `wallClock: WallClock`. `src/app/services.ts` constructs the real one (`{ now: () => Date.now() }`) alongside the existing browser services — this is the one new, explicit, obviously-named place a real wall clock enters the app, keeping every other module's "time is injected" guarantee intact. Test rigs add a `FakeWallClock` beside the existing `FakeClock` in `src/ui/compose/test-helpers.ts`.

### Updated components (markup/CSS only, same props shape unless noted)

- **`ComposeScreen.tsx`**: adds a `Header` region (wordmark + two `Status_Chip`s) above the log; reorders nothing else; the grid gains a header row.
- **`ConversationLog.tsx`**: renders size/colour-stepped entries (newest largest, in `--paper`; older smaller, in `--muted`) and a formatted time per entry using `formatClockTime(entry.spokenAt)`.
- **`MessageLine.tsx`**: wraps in a fixed-height, overflow-clipped container that keeps the bottom (most recent) lines and caret visible instead of growing or scrolling.
- **`Tape.tsx`**: taller strip (~72 px), a fixed print-head mark at ~70% width, left-edge fade mask; the grouping logic (`groupEntries`) is unchanged.
- **`HoldMeter.tsx`**: visual rework only (tick marks, legible zone labels with a shortened visual label and full `aria-valuetext`); `hold-meter.ts`'s pure math (`holdMeterZone`, `holdMeterBoundaries`, `steppedFraction`) is unchanged, already pure and already property-tested (`hold-meter.property.test.ts` exists).
- **`BrassKey.tsx`**: visual rework of the plate/knob/press feedback; `switchTargetProps()`, `role="button"`, `aria-pressed` and the accessible name stay.
- **`ActionMenu.tsx`**: scrim added as a sibling element positioned so it and the menu never cover the key's grid area; no change to scan markup, roles or behaviour.
- **`WelcomeScreen.tsx`**: adds a static SVG rule with Morse dots/bars for "SOUNDER" (drawn from `encode()` in the engine, mirroring how `tree-paths.ts` already avoids a second code table) and a quiet knob hint; no animation, no new switch target.

## Data Models

```ts
// src/compose/types.ts — LogEntry gains one field, nothing removed
export interface LogEntry {
  readonly text: string;
  readonly timestamp: number;   // unchanged: monotonic Clock value, used for ordering only
  readonly spokenAt: number;    // new: wall-clock epoch ms, for display formatting only
}
```

`composer.ts`'s `speak()` gains a second parameter (`spokenAt: number`) alongside the existing `timestamp`, both supplied by the caller — no new clock read inside `compose/`. The composer input type for `cmd:speak` carries both.

```ts
// tree-layout.ts
export interface LayoutNode { key: string; path: TreePath; x: number; y: number; radius: number; strokeWidth: number; fontSize: number }
export interface TreeLayout { width: number; height: number; nodes: readonly LayoutNode[] }
```

No persisted state changes. No new localStorage keys. No change to `ComposeSettings`.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Using property-based testing makes sense for `tree-layout.ts` because it is a pure function with a large structured input space (width × sequence) and clear universal invariants (no overlap, no clipping, monotonic radius, determinism). It does not make sense for the rest of this feature, which is markup, CSS and static copy with no input/output behaviour worth quantifying universally; that work is covered by example-based and accessibility tests in the Testing Strategy below.

### Property 1: Nodes never overlap

*For any* available width from 320 to 1440 px and *for any* sequence of elements the keyer can produce (0 to 9 elements), every pair of distinct nodes returned by `layoutTree` has a centre-to-centre distance at least as large as the sum of their radii.

**Validates: Requirements 4.2, 6.4, 17.2**

### Property 2: Nodes stay inside the tree's bounds

*For any* available width from 320 to 1440 px and *for any* sequence of elements the keyer can produce (0 to 9 elements), every node returned by `layoutTree`, expanded by half its stroke width, lies within `[0, width] x [0, height]`.

**Validates: Requirements 4.3, 6.2, 6.4, 17.3**

### Property 3: Radius never grows with depth

*For any* available width from 320 to 1440 px, for any two nodes returned by `layoutTree` where one node's path is a strict prefix of the other's, the deeper node's radius is less than or equal to the shallower node's radius.

**Validates: Requirements 4.4, 17.4**

### Property 4: Layout is deterministic

*For any* available width from 320 to 1440 px and *for any* sequence of elements the keyer can produce, calling `layoutTree` twice with the same arguments returns layouts that are deeply equal.

**Validates: Requirements 4.1, 17.5**

### Reflection on redundancy

The no-overlap and in-bounds checks above are independent of each other (one is about pairwise distance, the other about absolute position) and neither is redundant with the other. Requirement 4.10 (all four base levels always present) and 6.1/6.5 (deep levels placed below, outer height stable) are not written as separate properties: they are preconditions the test generators enforce (sequences up to 9 elements always include the base levels by construction via `visibleNodes`) and are exercised as a byproduct of the checks above at every generated width and sequence, not as independent universal statements. Requirement 17.6's exhaustive integer-width sweep for the empty sequence is kept as a dedicated example-based test, not folded into the generated checks, because the requirement explicitly asks for exhaustive coverage of one fixed input dimension rather than a randomised universal claim.

## Error Handling

- **Width unavailable or zero** (e.g. first paint before layout, or a detached test container): `layoutTree` clamps to `[320, 1440]` and never divides by zero; `MorseTree.tsx` renders the clamped layout rather than skipping render, so the tree is never blank.
- **Unknown or future command sequences deeper than 9 elements**: out of scope for the engine (9 is the longest existing command per `tree-paths.ts`'s own `findCommandSequences` loop), but `layoutTree` degrades by continuing to clamp into bounds rather than throwing, so a future, longer command cannot crash the tree.
- **Speech unavailable**: unchanged behaviour (`ConversationLog` already shows the latest entry large and a note); the new `spokenAt` field is still populated normally since speaking still runs through `composer.ts`'s `speak()` regardless of whether `speaker.isAvailable()`.
- **Resize mid-press**: the tree's `ResizeObserver` callback only re-renders; it never fires inside the switch down/up handlers, so it cannot add latency to press feedback (Hard constraint: input latency).
- **Reduced motion / high contrast / paper themes**: handled entirely in CSS via existing tokens and the existing `.reduced-motion` class and `prefers-reduced-motion` media query; no new JS branching needed beyond what `HoldMeter.tsx` and `Tape.tsx` already do.

## Testing Strategy

**Property tests** (`src/ui/compose/tree-layout.property.test.ts`, fast-check, ≥100 iterations each, tagged with the design property):

- Generators: `fc.integer({ min: 320, max: 1440 })` for width; a recursive generator over `{dot, dash}` of length 0–9 for the sequence (reusing the `Element` arbitrary pattern already in `src/compose/test-helpers.ts` / `src/engine/test-helpers.ts`).
- Property 1, Property 2, Property 3, Property 4 each as one property test, per the rule that every correctness property gets a single property-based test.
- Requirement 17.6's exhaustive sweep (every integer width 320–1440, empty sequence) is a separate example-based `it.each`-style loop in the same file, not a `fc` property, asserting the same overlap/bounds checks as a regression net at full density for the one dimension that matters most (base-level spacing).
- Any shrunk counterexample found is captured as a fixed regression case per the project's testing rules.

**Unit tests** (`*.test.ts(x)`, example-based):

- `tree-layout.test.ts`: the exact reference-width example from Requirement 4.4 (radii ≈ 17/15/13/11 at 390 px), and a floor check that base-level font size ≥ 10 px at 360 px width (Requirement 4.5).
- `clock-time.test.ts`: `formatClockTime` for a handful of fixed epoch timestamps, including midnight rollover and single-digit hour/minute padding.
- `composer.test.ts`: extend to assert `speak()` stores the given `spokenAt` on the new `LogEntry` field without altering `timestamp`'s existing meaning (composer still takes both values as parameters, reads no clock).
- `ConversationLog` rendering: entry order, size/colour step, empty state, speech-unavailable large-entry case, and that the formatted time text appears per entry.
- `MessageLine`, `Tape`, `HoldMeter`, `BrassKey`, `ActionMenu`, `WelcomeScreen`: markup/attribute assertions for the specific acceptance criteria that are example-shaped (header height, chip text, scrim non-overlap with the key's bounding box, Welcome's static Morse rule, etc.), following the existing style of `MorseTree.test.tsx`.

**End-to-end tests** (Playwright, switch-key events only, extending `tests/e2e/`):

- Axe scans at the three review viewports and in the two non-default themes, per Requirement 18.
- The five states named in Requirement 16 at the three review viewports, driving the screenshot script.
- A regression pass confirming the action menu never visually covers the key's bounding box while open, and that the message line clips old content without page scroll at 360×640 and 390×844.

**Regression**: `npm run check` and `npm run test:e2e` must stay green; any existing test touching markup this feature changes is updated to assert the same behaviour against new markup, never weakened, per Requirement 19.3.
