# Design Document

## Overview

Sounder works, but a newcomer who opens it cannot tell what it is or how to begin. This spec makes the app explain itself and fixes the layout a visitor sees first, in three parts done in order: a measured investigation of the end-to-end slowdown (Requirement 1), onboarding (the Welcome demonstration, a four-card tour, new Welcome choices, "How it works" in More, and first-session hints in Compose), and the layout of every screen on desktop and the details a newcomer reads first.

The design follows the code-health shape exactly. Each new screen with its own state (the Tour, and the Welcome demonstration's player) is a **pure navigator or timeline** with property tests plus a **thin connector** built on the shared `createSwitchPresses`, `createEmitter`, `createAnnouncer` and `scanGesture` helpers in `src/ui/shared`. All reasoning logic — the demonstration and illustration timelines, the hint sequence, the hint store migration, and the desktop layout tokens — lives in plain TypeScript modules that take time from the injected clock and import nothing from React, the DOM, `src/speech`, `src/state` or `src/app`. No new runtime dependency is added. The one steering edit (the scan-highlight line in `design-language.md`) and the one new screen value (`tour` in `structure.md`) are the resolutions the user already approved.

The user has approved every resolution in `requirements.md`. This design treats them as settled: scenes carry a visible "Demonstration" caption, make no sound or speech, hold their final frame, and show one still frame under reduced motion; the scan highlight becomes an inset ring (with the matching `design-language.md` edit); the Welcome choices end with a Back item; long-hold copy names the operator's own setting or the Menu zone; the Welcome prompt names the configured primary switch key; hints sit in the Compose status line region; a `tour` screen value is added to `structure.md`; and a Returning_Device treats all hints as done.

### Research notes (checked against the working tree)

- **Welcome flow today.** `App.tsx` holds `screen` plus a `choosing` boolean. `useWelcomePress` subscribes to `alarm.screenHub`; the first down calls `sound.ensureRunning()` and the matching up calls `onEnd(welcomeChoice.get())`, which sets `choosing` (null choice) or goes to Compose (stored choice). The Wake_Press is never keyed. `WelcomeScreen.tsx` is a static picture with no controller and a full-viewport `welcome-key-target`; it never sees the switch through a connector. `WelcomeChoices.tsx` uses `useScanScreen` over `createScanScreenController` with the items `start`, `learn`, `back`.
- **Shared screen machinery.** `createScanScreenController` (`src/ui/shared/scan-screen-controller.ts`) wraps `createSwitchPresses` + `createEmitter` + `createAnnouncer` + `scanGesture` + `nextScanIndex`. `SwitchScreenFrame.tsx` is the shared column (Header, eyebrow, title, content, status twin, hold meter, brass key, live region) used by Settings, About, Welcome choices and Learn. `createSwitchPresses` already cancels any queued frame on every up and re-requests one only while a press is down or `wantsFrames()` is true (code-health Decision 1); `activeSource`, `pressStartedAt`, `now` and `schedule` are exposed. `createAnnouncer` has `announce` (new id) and `amend` (same id).
- **Scan highlight today.** `scan-list.css` draws `.scan-item.is-highlighted` as `border-color: --brass` plus `transform: scale(1.02)`; `.scan-item--card` offsets this with a 3 px margin that drops to 0 when highlighted. So a highlighted row is 2 % wider than its neighbours. `ScanList.tsx`'s header comment and `design-language.md` (Layout, and the Colour "scan highlight" line) both describe a scale-up.
- **Tree layout today.** `tree-layout.ts` is pure with properties in `tree-layout.property.test.ts` (no overlap, inside bounds, deeper never larger, deterministic, one height per width). `MIN_FONT_SIZE` is 10. Measured fourth-row radius/font: width 358 → r 9.3, font 10.2; width 520 → r 14.2, font 15.6; width 600 → r 16.6, font 18.3. The deep level always reserves two rows below the base, so a four-element tree's height already includes the deep rows (measured identical height for `[]` and a five-element sequence at every width). The legend sits at `root.cy + root.r + 11`.
- **Compose layout today.** `compose.css`: phones are one column (`.compose__col { display: contents }`); from 1024 px the page is `flex-direction: row` with a left column (header, log, message, suggestions) and a right column (tree, tape, controls: meter row, status, key). The key is `height: 33.4dvh` on phones and `clamp(280px, 36dvh, 340px)` on desktop. The log shows the three newest entries (`ConversationLog` slices `-3`; `.log__row:nth-last-child` rules reveal them by height). `MessageLine` clips overflow and keeps the newest lines in view with `scrollTop`. The empty message shows "Tap the key for E". `StatusLine` (`StatusLine.tsx`) is a polite `role="status"` live region showing `notice ?? announcement.text || "Ready"`, with the zone name while the switch is down.
- **Tape today.** `Tape.tsx` draws a strip with a fixed print head at `left: 70%` (`.tape__head` with `::before`/`::after` notches top and bottom joined by a 1 px line). Empty text (`.tape__empty`) sits `left: space-2; right: 32%`, so it already stops left of the head. The strip masks and fades at the left edge.
- **Number editor today.** `NumberEditor.tsx` + `settings.css`: `.number-editor` is `flex: 1 1 auto` with `justify-content` left at the default (`flex-start`), `gap: space-1`, bordered, `overflow-y: auto`. With only value, range, ruler and a short preview, the group clusters at the top and the rest is empty.
- **Learn status today.** `learn-views.ts` `keyingScreen` builds `instruction` ("Key E.") and `target.words` ("E: dot"); the controller announces `${instruction} ${target.words}` → "Key E. E: dot", which repeats "E" and is not one sentence. `TargetCode.tsx` draws dots as 18 px circles and dashes as 54 px bars regardless of the letter's cap height (`keying__letter` is `max(96px, 6rem)`).
- **Settings eyebrow.** `SettingsScreen` passes `eyebrow={snapshot.subtitle ?? "Settings"}`, so the top Settings screen shows "SETTINGS" over the title "Settings" — a label repeating the title. Learn shows "Learn" over "Learn" while keying. `WelcomeChoices` shows `Using: <source>`. About and the lesson list show none. There is no single rule for the Screen_Label.
- **Stores.** Every persisted store goes through `guarded-storage.ts`. `createValueStore` gives single-value stores the newer-version guard, the memory fallback and `persistence()`. `welcome-choice-store.ts`, `learn-progress-store.ts` and `offline-note-store.ts` are built on it. `screen-deps.ts` `resetEverything` clears the welcome choice, learned words, phrases, lessons and the log.
- **e2e harness.** `tests/e2e/helpers/switch.ts`: `openApp` installs the fake clock at 0 then `pauseClock` pauses a little after the page's current time; `press`/`tap`/`hold`/`longHold`/`wait` use `page.clock.runFor`; `wake()` taps once and, if Welcome choices show, holds to pick the highlighted first item. `compose-design.spec.ts`'s `axe()` calls `page.clock.resume()` then `AxeBuilder.analyze()`. `playwright.config.ts` is `fullyParallel`, default workers locally, projects `chromium`, `mobile-chrome`, `offline`, `perf`.
- **Playwright clock** (checked against current docs): after `pauseAt`, no timers fire until `runFor`/`fastForward`/`resume`; `resume()` lets real timers run again. The app's own frames and `requestAnimationFrame`-driven work resume with the clock. This is why the axe scan runs the app in real time.
- **Vite** (checked against current docs): `server.warmup.clientFiles` pre-transforms frequently used modules so the dev server avoids a transform waterfall on first load; it affects dev-server startup only, not the production build or runtime, and adds no dependency.

### The end-to-end slowdown (Requirement 1), done first

Before any source or test file changes, the implementer measures and records a baseline in the Build_Log, then investigates, fixes the cause in the app or a shared helper (not per test), and only then relaxes a timeout if a real cost remains.

**Plan.**

1. **Baseline (1.1, 1.9).** On a quiet machine, run `npm run test:e2e` and record total duration and passed/skipped/failed counts, plus the machine load. Record the 5.7-minute pre-code-health reference and the 8.7-minute post figure from the request.
2. **Per-test timing (1.2, 1.3).** Run the Compose "message and log" axe tests (mobile-chrome 390×844 and chromium 1280×800) both in a full parallel run and alone, recording each duration. Check out the commit before code-health (`24c1567`'s parent region) and the current commit (`5fd75f3`) and compare per-test durations on the same machine with `--reporter=json`, recording the tests whose duration grew most.
3. **Candidate causes to check (1.4).** All are read, and the finding recorded, before any fix:
   - **Frame loop while the clock runs real-time.** `axe()` calls `page.clock.resume()`. Any `wantsFrames()` that stays true re-requests a frame every tick through `onFrame → schedule`, so a controller that never settles spins a `requestAnimationFrame` loop during the whole axe scan. The "message and log" state leaves a committed message with no letter pending, so Compose's `keyerPending()` is false and it should be idle — but the axe scan at 1280×800 also mounts the desktop layout. Confirm with `vite --debug` and a counter that Compose requests no frame while idle after the last up.
   - **Announcer / live-region churn.** A `useSyncExternalStore` snapshot that changes identity every frame forces React to re-render under the live axe scan. Check whether `getSnapshot` returns a stable object while idle.
   - **Wake_Helper cost.** `wake()` does `press` + `wait(200)` + a visibility check + another `press`; the `wait(200)` advances the fake clock, cheap. The real cost is the `message and log` reach keying many letters with `clock.runFor`; that is inherent, not a regression, and is recorded as such.
   - **Axe helper.** `AxeBuilder().analyze()` with colour-contrast over the whole page is the dominant cost; the live-timer resume is what lets any residual app frame loop steal CPU during it.
4. **Fix (1.5, 1.6).** If a connector does frame work while the switch is up and nothing is pending, the fix is in `createSwitchPresses` or the offending connector's `wantsFrames`, once, so every screen benefits; a unit test pins that `scheduler.pending === 0` and `scheduler.requested` stops growing after the last up with nothing pending. The new Welcome and Tour connectors are built to the same rule from the start: a scene that has reached its held final frame requests no further frames (see Demonstration below), so resuming real timers during an axe scan of Welcome or a Tour card does not spin a loop.
5. **Reliability without hiding a slowdown (1.7, 1.8).** The goal is that the "message and log" axe tests pass within the default 30 s timeout in the full parallel run. The design does **not** raise the timeout to paper over the cost: the fix removes the idle frame loop so the scan is bounded by axe itself. Only if a measured, irreducible cost remains (for example axe over the large desktop message) does a test keep a longer timeout or `test.slow()`, and then it carries a comment with the measured duration and the reason, and the Build_Log records the measurement (1.8). The before/after/reference durations and the machine load at each are recorded (1.9).

The investigation's findings shape nothing else in this design; the onboarding and layout work below is written so that every new scene settles to a still, frame-free state, which is the property that keeps the axe scans bounded.

## Architecture

The import arrows of `structure.md` are unchanged. The new modules slot into existing folders:

```mermaid
graph RL
  app --> ui
  ui --> compose
  ui --> speech
  ui --> state
  ui --> input
  compose --> engine
  input --> engine
```

- `src/ui/shared/` gains the Welcome demonstration (timeline + connector + screen), the Lamp_Light, and the shared desktop-layout stylesheet.
- `src/ui/tour/` is the new folder for the Tour (navigator, connector, screen, illustrations, CSS), following the per-screen shape of `ui/compose`, `ui/learn` and `ui/phrases`.
- `src/ui/compose/` gains the pure Hint_Sequence and its wiring into the Compose controller and Status_Line.
- `src/state/` gains the Hint_Store (`createValueStore`).
- `src/app/App.tsx` gains a `tour` screen value and the first-run routing; `screen-deps.ts` clears the Hint_Store on Reset everything and builds the tour deps.

Every new screen is a **Connector over a pure core**, exactly as code-health established:

```mermaid
graph TD
  subgraph "Tour"
    TC["tour-controller.ts (Connector, built on shared helpers)"]
    TN["tour-nav.ts (pure Navigator): view x gesture x context -> next view + effects"]
    TC -->|press gestures| TN
    TN -->|effects| TC
  end
  subgraph "Welcome demo"
    WC["welcome-controller.ts (Connector)"]
    WT["demo-timeline.ts (pure: time -> frame)"]
    WC -->|clock.now via frames| WT
  end
  TC --> P["shared/switch-presses.ts"]
  TC --> E["shared/emitter.ts"]
  TC --> SG["shared/scan-gesture.ts"]
  WC --> P
```

The Welcome demonstration needs a connector (not a plain `createScanScreenController`) because it must drive its own animation frames from the clock while idle for input, and stop on the Wake_Press down. The Tour is a scan-free switch screen: one card at a time, the three gestures mapped by the navigator, so it reuses `createSwitchPresses` + `createEmitter` + `createAnnouncer` directly (not `createScanScreenController`, which assumes a scan list).

## Components and Interfaces

### Self-playing scenes: the demonstration and illustration timelines (pure)

The Demonstration and the four Tour Illustrations are scenes built from the app's real components, driven by a pure timeline that is a function of elapsed time. This keeps "time is injected" (Requirement 2.6, 3.11) and lets property and unit tests run on virtual time.

**`src/ui/shared/demo-timeline.ts`** (new, ~90 lines):

```ts
/** One drawn frame of a scene, built from the app's real component inputs. */
export interface SceneFrame {
  /** Elements inked on the tape so far (dots only for the demo: H then I). */
  readonly tape: readonly Element[];
  /** The message line text ("", "H", "HI"). */
  readonly message: string;
  /** The brass key's pressed state at this instant. */
  readonly keyPressed: boolean;
  /** The spoken line to show as said, or null before it is said. */
  readonly spokenLine: string | null;
  /** The hold-meter reading to show, or null (used by Tour illustrations). */
  readonly holdFraction: number | null;
}

export interface Timeline {
  /** The whole loop length, including the final rest. */
  readonly periodMs: number;
  /** The frame at elapsed time t (0 <= t); wraps by periodMs. */
  frameAt(elapsedMs: number): SceneFrame;
  /** The completed frame shown at rest and under reduced motion. */
  readonly completedFrame: SceneFrame;
}

/** The Welcome demonstration: four taps -> H, a pause, two taps -> I, then "Hi" spoken, then rest. */
export function createDemoTimeline(): Timeline;
```

The timeline is built from a list of `{ atMs, frame }` keyframes; `frameAt` finds the last keyframe at or before `elapsedMs % periodMs`. Because it only ever returns one of a fixed set of keyframe frames, each scene field changes a bounded number of times per loop, and the keyframe spacing is chosen so no field changes more than three times a second (Requirement 3.8, 6.12). The final keyframe (the `completedFrame`: four+two dots, "HI", "Hi" shown as spoken) spans the rest window before the loop restarts (3.4), so `frameAt(t)` equals `completedFrame` throughout the rest and `frameAt(t) === frameAt(t + periodMs)`.

Each Tour Illustration is a short timeline or a single `completedFrame` built the same way, from the real `BrassKey`, `HoldMeter`, `MorseTree`, `Tape`, `MessageLine` and `ActionMenu` at a small size:

- Card 1: the brass key, with the accepted switches named in text (space bar, touch, game controller, accessibility switch). A still frame (Requirement 6.3).
- Card 2: the hold meter filling past the dot zone into the dash zone (`holdFraction` stepping), and the Morse tree with the paths to E and T lit (6.5).
- Card 3: the tape printing four dots, H in the message line, and one suggestion (6.7).
- Card 4: the action menu with Speak highlighted and the spoken line (6.10).

**`src/ui/tour/illustrations.ts`** holds the four illustration timelines (or still frames) as pure data, so the connector plays them with the same `frameAt` contract.

### The Welcome demonstration connector and screen

**`src/ui/shared/welcome-controller.ts`** (new Connector, ~120 lines). It owns the demonstration player and the Wake_Press, built on the shared helpers so there is no per-screen copy of press, frame, emitter or announcer handling (Requirement 2.3).

```ts
export interface WelcomeControllerDeps extends SwitchPressesDeps {
  readonly reducedMotion: () => boolean;
}
export interface WelcomeSnapshot {
  readonly frame: SceneFrame;
  readonly activeSource: SwitchSource | null;
  readonly pressStartedAt: number | null;
  readonly now: number;
}
export interface WelcomeController {
  getSnapshot(): WelcomeSnapshot;
  subscribe(listener: () => void): () => void;
  start(): void;
  stop(): void;
  /** The Wake_Press ended: the App reads the stored choice and routes on. */
  onWake(listener: () => void): () => void;
}
```

Behaviour:

- On `start`, if reduced motion is on, the snapshot holds `timeline.completedFrame` and the connector requests **no** frames (Requirement 3.10, 5.6). Otherwise it records the clock time at start (`startedAt`) and asks for frames.
- `wantsFrames()` is true only while the demonstration is still playing: `clock.now() - startedAt < timeline.periodMs * loops` with the scene looping, i.e. while not stopped. On each frame the snapshot's `frame` is `timeline.frameAt(now - startedAt)`. Because the timeline rests on its completed frame and loops, the connector keeps requesting frames while playing (Requirement 3.4) — this is intentional motion on Welcome, and it stops the moment a press begins, so it never spins during an axe scan after the Wake_Press.
- `onDown` (the Wake_Press down): the connector stops the demonstration (sets a `stopped` flag so `wantsFrames()` becomes false and the snapshot freezes on the current frame), lets `createSwitchPresses` start the sidetone/sounder feedback as on every screen, and publishes (Requirement 3.9). The scene makes no sound or speech of its own: the connector is given no speaker, and the demonstration never calls `sound` (Requirement 3.7). The press feedback is the switch's own, not the scene's.
- `onPress` (the Wake_Press up): the connector emits `onWake`. The App then reads `welcomeChoice.get()` and routes (Decision 1/2 below). The Wake_Press is never keyed (Requirement 3.12).
- The connector takes no `onFrame` keyer work; the only frame work is recomputing the scene frame from `clock.now()`.

**`src/ui/shared/WelcomeScreen.tsx`** is rewritten to render the connector's snapshot through `useSyncExternalStore` (a `useWelcomeController` hook mirrors `useScanScreen`). Top to bottom on a phone (Requirement 5.1): the wordmark in Fraunces, the story lines, the Demonstration, the Welcome_Prompt, and the real `BrassKey` in the same Key_Box as Compose. The whole viewport stays one switch target (5.7, 7.7 of one-switch): the `BrassKey` is the pointer target and the surrounding surface forwards presses, but the connector reads the switch through `alarm.screenHub`, so no aiming is needed.

- The Demonstration is a small cluster of the real `Tape`, `MessageLine` and `BrassKey` (and, in the completed frame, the spoken line) fed the timeline frame, inside a region with the visible caption "Demonstration" and `aria-label="Demonstration: four taps and two taps write HI, and Sounder says it"` (Requirement 3.5, 3.6).
- The Welcome_Prompt (Requirement 4): with a physical keyboard, "Press the space bar, or press the brass key", substituting `keyName(settings.keyboardKeys.primary)` for "the space bar" when the primary key is not Space; without a physical keyboard, "Press the brass key". It replaces today's "Press any key, tap or click to begin" and is the only "how to begin" line (4.4).
- **Keyboard detection (4.3):** a pure helper `hasPhysicalKeyboard()` reads `matchMedia("(any-pointer: coarse)")` and the absence of a fine pointer is not enough on its own; the reliable, permission-free signal is `navigator.maxTouchPoints === 0` combined with a `(hover: hover) and (pointer: fine)` match. The design uses: a keyboard is assumed present unless the device is touch-only (`navigator.maxTouchPoints > 0 && matchMedia("(pointer: coarse)").matches && !matchMedia("(hover: hover)").matches`). No network, no permission. The chosen expression is stated once in `keyboard-detection.ts` with its reasoning, and the prompt text is a pure function of `(hasKeyboard, primaryKeyName)` so it is unit-tested directly.

**Lamp_Light (Requirement 5.2, 5.3, 5.8):** a soft radial light behind the Welcome content, drawn with a token-based `radial-gradient`, shown in Telegraph and Paper and hidden in High contrast (a `.theme-high-contrast .welcome-lamp { display: none }` rule). Text contrast is checked over the lit background by the axe pass (Requirement 21.7) at every theme.

**Reveal (Requirement 5.4–5.6):** a sub-second CSS reveal of the content on first load, which still accepts the Wake_Press while playing (the connector is live from `start`), and is absent under reduced motion. The reveal is pure CSS (animation under `:not(.reduced-motion)`), so it needs no timeline.

### The Tour: navigator, connector, screen (new `src/ui/tour/`)

**`src/ui/tour/tour-nav.ts`** (pure Navigator, ~90 lines). It imports nothing from React, the DOM, `src/speech`, `src/state` or `src/app` (Requirement 2.4).

```ts
export type TourMode = "first-run" | "replay";
export interface TourState {
  readonly card: number;          // 0..3
  readonly mode: TourMode;
}
export type TourGesture = "next" | "skip" | "back"; // tap, hold, long hold
export type TourExit =
  | { readonly type: "choices" }    // first-run: show Welcome_Choices
  | { readonly type: "welcome" }    // first-run: back to Welcome_Screen, restart demo
  | { readonly type: "compose" };   // replay: return to Compose
export interface TourResult {
  readonly state: TourState;
  /** When the Tour leaves itself; null while it stays on a card. */
  readonly exit: TourExit | null;
  /** The headline and lines to announce once, when the card changed. */
  readonly announce: string | null;
}
export const FIRST_CARD = 0;
export const LAST_CARD = 3;
export function tourStart(mode: TourMode): TourState;
export function tourReduce(state: TourState, gesture: TourGesture): TourResult;
```

Transitions (Requirement 7 and 9.3), identical in shape to the other navigators:

- `next` (tap) on a card other than the last → next card (7.1); on the last card → `exit` `choices` in first-run (7.2) or `compose` in replay (9.3).
- `skip` (hold) on any card → `choices` in first-run (7.3) or `compose` in replay (9.3).
- `back` (long hold) on a card other than the first → previous card (7.4); on the first card → `welcome` in first-run (7.5, the App restarts the demonstration) or `compose` in replay (9.3).
- The navigator never advances on a timer (7.7) and the card index always stays within 0..3 (Requirement 20.4). In two-switch mode the connector maps the dot switch to `next` and the dash switch to `skip` via `scanGesture`, and a long hold on either to `back` (7.8), exactly as `scan-gesture.ts` already does.

**`src/ui/tour/tour-controller.ts`** (Connector, ~140 lines) built on `createSwitchPresses`, `createEmitter`, `createAnnouncer` and `scanGesture` (Requirement 2.3):

```ts
export interface TourControllerDeps extends ScanScreenDeps {
  readonly reducedMotion: () => boolean;
}
export interface TourSnapshot {
  readonly card: number;
  readonly mode: TourMode;
  readonly frame: SceneFrame;        // the current card's illustration frame
  readonly announcement: LiveAnnouncement;
  readonly activeSource: SwitchSource | null;
  readonly timing: EffectiveTiming;
  readonly now: number;
  readonly pressStartedAt: number | null;
}
export interface TourController {
  getSnapshot(): TourSnapshot;
  subscribe(l: () => void): () => void;
  start(): void;
  stop(): void;
  onExit(l: (exit: TourExit) => void): () => void;
}
```

The connector classifies each finished press with `scanGesture` (tap→next, hold→skip is mapped from `choose`, long hold→back is `back`), calls `tourReduce`, announces the new card's headline and lines once through the announcer (Requirement 6.14), and on an `exit` emits `onExit`. The current card's illustration plays from the clock via `wantsFrames()` while the illustration has not reached its completed frame; once it rests, the connector requests no more frames, so the Tour is idle for the axe scan (Requirement 1.5, 21.7). Under reduced motion each illustration is its still completed frame (Requirement 6.12).

**`src/ui/tour/TourScreen.tsx`** renders inside `SwitchScreenFrame` (so the header, hold meter, status twin and brass key match every other screen and the Desktop_Layout applies). The title is "How Sounder works" (Requirement 6.1). The content is one `Tour_Card` at a time (Requirement 7.9): a headline, one or two lines, the Illustration (real components fed the frame, with the visible "Demonstration" caption and `aria-hidden` sound/speech — none is wired), and the `Tour_Progress` (four marks, current filled, with `aria-label="N of 4"`, Requirement 6.13). The brass key has no scan position (7.9). The hold-meter zones are labelled for the Tour's gestures — `{ dot: "Next", dash: "Skip", menu: "Back" }` (Requirement 7.6). Card 4's text names the hold duration from `Effective_Long_Hold` or the Menu zone (Requirement 6.9, conflict 5): the design names the hold meter's **Menu zone** ("hold until the meter reaches Menu"), which needs no number and stays correct as adaptive timing moves, and uses the same wording in the Compose word hint for consistency.

Card copy keeps the approved meanings (Requirement 6.2, 6.4, 6.6, 6.8) in sentence case with no exclamation marks (2.11, 6.15).

### Welcome choices after the tour (`WelcomeChoices.tsx`)

The item list grows to four cards (Requirement 8.1), in order: "Try it: a one-minute guide", "Start talking", "Show the tour again", "Back". The scan screen already ends with Back (one-switch rule 3). The first item is highlighted first on a New_Device (8.2). The `onChoose` callback maps:

- "Try it: a one-minute guide" → store `welcomeChoice "learn"`, open the Learn guide at its first step (8.3) — the App's existing `chooseWelcome("learn")` path.
- "Start talking" → store `"start"`, open Compose (8.4).
- "Show the tour again" → the App shows the Tour at card 0 and stores **no** choice (8.5).
- "Back" or a long hold → the App shows the Tour at the last card (8.6).

`useScanScreen`'s tap-next-wrap, hold-choose mapping is unchanged (8.7). The stored choice keeps the key `sounder:v1:welcome` and shape `{ version: 1, chosen }` (8.9), so a Returning_Device goes straight from the Wake_Press to Compose (8.8).

Because the choices now carry four application outcomes rather than two, the item list in `WelcomeChoices.tsx` gains `tour` and the component reports which card id was chosen (it maps `start`/`learn` today); the App supplies callbacks for all four.

### App shell routing (`App.tsx`, `screen-deps.ts`)

A `tour` screen value is added to `Screen` and to `structure.md`'s Screens list and `ui/` folder list (Requirement 23.5, confirmed). The App holds, besides `screen` and `choosing`, a `tourMode` (`first-run` | `replay`). Routing (Decisions 1, 2):

- **New_Device:** the Wake_Press up (from the Welcome controller's `onWake`) finds no stored choice and shows the Tour in `first-run` mode at card 0 (replaces today's jump to `choosing`). The Tour's `onExit`:
  - `choices` → show `WelcomeChoices` (the `choosing` state).
  - `welcome` → show `WelcomeScreen` again, demonstration restarting (the controller restarts on mount).
  - (replay-only exits do not occur in first-run.)
- **Returning_Device:** the Wake_Press up finds a stored choice and opens Compose, with no Tour and no choices (8.8), and the Hint_Store reads every hint as done (Decision 2, Requirement 11.5).
- **"How it works"** from the More_List: the App shows the Tour in `replay` mode at card 0 (9.2) and marks every hint not done (9.5). The Tour's `onExit` `compose` returns to Compose with the message and log unchanged (9.4) — the App never touches the session, so Compose remounts on the same `session`. No Welcome choice is stored or changed (9.6).

`screen-deps.ts` builds the tour deps (`{ ...switches, session, settings, reducedMotion }`) and the welcome-controller deps, and `resetEverything` also clears the Hint_Store (Requirement 11.6, Decision 4). `buildScreenDeps` passes the four Welcome-choice callbacks.

### The More_List "How it works" item (`menu-registry.ts`)

A new item is added to the `moreMenuItems` submenu before "Learn" (Requirement 9.1): `{ id: "how-it-works", label: "How it works", order: 1, action: (c) => c.navigate("tour") }`, with the existing Settings/Learn/About shifted to orders 2–4. `NavigationTarget` gains `"tour"`, and the App's `navigate` handles it by showing the Tour in replay mode and marking hints not done. This keeps the menu a pure registry; the App owns what `tour` means.

### First-session hints in Compose

**`src/ui/compose/hint-sequence.ts`** (pure, ~90 lines). It imports nothing from React, the DOM, `src/speech`, `src/state` or `src/app` (Requirement 2.4). It is a reducer over the hint record and Compose events, deciding which single hint, if any, is shown.

```ts
export type HintId = "letter" | "word" | "suggestions" | "phrases";
/** Which hints are done; a Returning_Device with no record reads all true. */
export type HintRecord = Readonly<Record<HintId, boolean>>;
export const ALL_DONE: HintRecord;    // every hint done
export const NONE_DONE: HintRecord;   // a New_Device starting the session

export type ComposeHintEvent =
  | { readonly type: "letter-committed" }
  | { readonly type: "word-ended" }       // first space
  | { readonly type: "suggestions-shown" }
  | { readonly type: "menu-opened" }
  | { readonly type: "phrases-opened" }
  | { readonly type: "message-spoken" };

export interface HintState {
  readonly record: HintRecord;
  /** The hint shown now, or null. */
  readonly shown: HintId | null;
}
export function hintStart(record: HintRecord): HintState;
export interface HintStep {
  readonly state: HintState;
  /** The text to announce once when a hint first shows, or null. */
  readonly announce: string | null;
  /** Hints newly marked done, for the store to persist. */
  readonly done: readonly HintId[];
}
export function hintReduce(state: HintState, event: ComposeHintEvent): HintStep;
export function hintText(id: HintId): string;
```

Rules (Requirement 10, Decision 3), all pure and property-tested:

- A hint shows when its trigger event arrives and it is not done, at most one at a time, by priority letter > word > suggestions > phrases when two are due (Requirement 10.8, 20.6).
- Showing a hint yields its text to announce once (10.11) and does **not** mark it done; it is marked done only when the operator does what it teaches (10.6, Decision 3): the letter hint ends on `word-ended`; the word hint on `menu-opened` (then the operator chooses Speak); the suggestions hint on `menu-opened`; the phrases hint on `phrases-opened` or the first letter of the next message. `message-spoken` marks the letter, word and suggestions hints done whether or not they were shown (10.7), and after it only the phrases hint may show (20.5).
- The texts (Requirement 10.1), with the long-hold copy naming the Menu zone (conflict 5, matching card 4): letter "Pause a little longer to end the word, or keep keying"; word "Hold until the meter reaches Menu to open the menu, then choose Speak"; suggestions "Suggestions are first in the menu"; phrases "Phrases in the menu has ready-made sentences".
- A hint never hides on a timer (10.12); only the operator's action clears it.

**Wiring into `compose-controller.ts`.** The controller holds a `HintState` seeded from the Hint_Store, and feeds `hintReduce` from events it already detects without adding work to the switch-down handler (Requirement 10.13): a committed letter (keyer output), the first word space (composer output), the suggestions tracker first reporting a non-empty list, the menu opening, a navigate-to-phrases, and a spoken message. Each `HintStep` that marks hints done calls `hintStore.markDone(...)`, and the current `shown` hint and its one-shot announcement go into the snapshot. The controller publishes the hint through the **Announcer** (`announce` for a newly shown hint, so the live region reads it once, Requirement 10.11) joined with the latest press/announcement so the status text of the latest press stays visible (10.10).

**Status_Line (`StatusLine.tsx`).** It gains an optional `hint?: string | null`. When a hint is shown, the line shows the latest announcement text (or zone) and the hint together without the hint hiding the press text: the status keeps its one-line press/zone content and the hint sits on a second line within the Status_Line region (Requirement 10.9, 10.10), which at 360×640 does not make Compose scroll (10.14) because the status region reserves two lines in that layout. The hint is never a pop-up and never covers another element (10.9). The existing `notice` ("Learned words cleared") takes precedence over a hint for its one press, as today.

### Hint_Store (`src/state/hint-store.ts`, new)

Built on `createValueStore`, like the welcome and learn-progress stores (Requirement 11.1).

```ts
export const HINT_KEY = "sounder:v1:hints";
const HINT_VERSION = 1;
export interface HintStore {
  get(): HintRecord;
  markDone(...ids: HintId[]): void;
  clear(): void;            // Reset everything
  persistence(): Persistence;
}
export function createHintStore(storage?: Storage | null): HintStore;
```

- The stored shape is `{ version: 1, done: HintId[] }`. `parse` migrates any earlier, damaged or unknown value to a valid record (Requirement 11.2) by reading only known ids and ignoring the rest; it never throws.
- A Newer_Version_Data value freezes the store in memory and leaves the stored text unchanged (Requirement 11.3) — this is `createValueStore`/`guardedStorage`'s existing guard.
- Blocked or failing storage keeps the record in memory and reports `"memory-only"` from `persistence()` (11.4).
- **A Returning_Device with no stored record reads every hint as done** (11.5, Decision 2). The store cannot tell "new" from "returning" on its own, so the App decides: on a New_Device (no `sounder:v1:welcome`) the controller seeds the hint state from `NONE_DONE`; on a Returning_Device (a stored welcome choice but no hint record) it seeds from `ALL_DONE` and writes it. `createHintStore`'s `empty` is `ALL_DONE`, and the App, when it first stores a welcome choice for a brand-new operator, writes `NONE_DONE`, so a device that chose before this feature reads all-done.
- Reset everything clears it (11.6, Decision 4), and the README's storage table lists the key (11.7, 23.x).

### Desktop layout: one shared grid (`src/ui/shared/desktop-layout.css` + tokens)

Every screen must use the width of a laptop with the brass key in the same place as on Compose (Requirement 12). Today only Compose has a two-column desktop layout; `SwitchScreenFrame` and Phrases are a single centred column. The design introduces **one shared desktop grid**, declared once (Requirement 12.7), used by Compose, the Welcome screen, the Tour, the Welcome choices, Settings, Learn, About and Phrases.

**Tokens** in `theme.css`: `--desktop-breakpoint: 1024px` (the existing Compose breakpoint), `--key-column-width` (the right column width that makes the Key_Box equal Compose's), `--content-max` (the left column's maximum line length), and the existing `--column-desktop-max: 1200px`. The key height stays `clamp(280px, 36dvh, 340px)` so the Key_Box matches Compose within 1 px (Requirement 12.2, 21.8).

**`desktop-layout.css`** declares, from `--desktop-breakpoint` up, a two-column rule applied by a shared class the frames add (`.switch-screen` and `.compose` and `.phrases` all opt in): the screen's content in the left column capped at `--content-max`, and a right column of `--key-column-width` holding the hold meter, status twin and brass key in the same vertical order and position as Compose (Requirement 12.1, 12.3). `SwitchScreenFrame` is refactored so its `__controls` block (status, meter, key) is the right column on desktop and the bottom of the column on phones, matching Compose's structure, so the key geometry is literally the same rule. Below the breakpoint every screen keeps today's phone layout with the key at the bottom (12.8). Content is capped so nothing stretches at the Desktop_Sizes (12.5), and the page does not scroll on Compose, Welcome or the Tour (12.6) — those screens size to the viewport and scroll only inner regions.

Because `SwitchScreenFrame` already centres a single column and Compose already has the two-column desktop rule, the change is to lift the key/meter/status column out of both into `desktop-layout.css` and have both frames include it. This is the "declared once, not copied per screen" requirement (12.7).

### Compose desktop left column (`compose.css`, `ConversationLog.tsx`)

On desktop the left column reads like a conversation (Requirement 13):

- The log fills the space above the message, newest at the bottom (13.1). The newest entry is kept in view by the program with no operator action (13.2): `ConversationLog` gains a ref that scrolls its own box to the bottom on a new entry (like `MessageLine` does), and on desktop it shows more than three entries, scrolling inside its own box while the page does not scroll (13.3). This is the approved resolution of conflict 4: the page never scrolls, the newest entry is always kept in view, and pointer scrolling of the log is an extra the operator never needs.
- Older entries step down in emphasis by size and weight, not opacity, so every entry keeps at least 7:1 contrast in every theme (13.4) — the existing `--color-paper`/`--color-muted` on `--color-ink` already clear 7:1; the design keeps muted for older entries and verifies the ratio in the axe/contrast pass. To show more than three entries on desktop without an opacity fade, the `log__entry--older` tier is reused for all older entries and `ConversationLog`'s slice grows on desktop (a prop or a CSS-driven reveal); the three-entry phone behaviour and its test are unchanged (the test asserts the three newest on a short layout).
- The message box sits at the bottom of the left column at a height set in the design, with the suggestion strip directly under it (13.5); the suggestion strip's bottom edge aligns with the Key_Box bottom within 2 px (13.6) — today's `.compose__suggestions` negative-margin trick is replaced by aligning both columns' bottoms to the same grid baseline. Message text stays at least 40 px at the Desktop_Sizes (13.7), as the existing `3rem` rule gives.

### The Morse tree on phones (`tree-layout.ts`, `MorseTree.tsx`, `compose.css`)

The tree must be readable on a phone (Requirement 14):

- The tree spans the full width of the content column (14.1) — `.compose__tree`/`.morse-tree-wrap` already fill their column; the design ensures the SVG `viewBox` width tracks the measured width (it does, via `useElementWidth`).
- At 390 px wide the fourth-row letters are at least 11 px (14.2). Measured today at 390 px: fourth-row font ~10.2 px (radius 9.3). The design raises the reference radii or the minimum so the fourth row reaches 11 px at 390 px, by setting `MIN_FONT_SIZE = 11` and adjusting `REFERENCE_RADII` so `fontFor(r) >= 11` at the reference width while keeping the no-overlap and inside-bounds properties. The extended property (14.6) asserts every letter is at least the design minimum for all widths in range.
- Letters keep at least 4.5:1 contrast against their node in every theme (14.3) — the node fill/text tokens already do; verified by the contrast pass.
- The Deep_Level is drawn inside the tree's own area with no height reserved when unused (14.4). Today the layout reserves two deep rows for every sequence (measured identical height for `[]` and a five-element sequence). The design changes `geometryFor` so the height is the base-only height until the sequence passes four elements, and the deep rows extend the area only when present — while keeping "one height per width whatever the sequence" **for sequences of the same depth class**. Requirement 14.7 keeps the existing properties passing with the deep level inside the area; the "one height per width" property is refined so it holds per depth class (base vs deep), which the design states explicitly and the property test encodes. The Tree_Legend is placed so no edge, node or letter crosses it (14.5) — it already sits just under the root in a reserved band; the design keeps a clear band for it.

### The paper tape (`Tape.tsx`, `compose.css`)

The tape must read as one strip (Requirement 15). Today it is already one strip with a fixed head at 70 % and empty text to the left of the head. The design makes the Head_Marker slim: small notches at top and bottom joined by a hairline (15.2) — the `.tape__head` `::before`/`::after` notches are kept but narrowed and the connecting line thinned to a hairline, so the head does not split the strip in two (addressing the screenshot finding). The empty-state text stays to the left of the head with no line crossing it (15.3). All tape behaviour (inked elements, letters on commit, struck-through rejects, stepping under reduced motion) is unchanged (15.4).

**Visual review, round 1 (changes to this design).** The hairline still read as a seam, so the head is now two notches and no line; the guide line runs through unbroken. The marks overlapped because every group was shifted by half its own width with a CSS transform; letters are now placed by a pure `tape-layout.ts` in px from the head (newest centred on the head), with the Morse proportion between marks: one unit inside a letter, three between letters, seven between words, and each label centred under its own marks. A word space is a new `space` tape entry, added by the composer only when the space is added to the message. Properties 14 to 16 cover it (no two marks overlap, each label centred within its marks, gaps grow from element to letter to word, the newest letter on the head).

**Final screenshots (task group 13).** The tape windows whole letters: `visibleTapeGroups` groups the entries first and keeps a group only when its newest entry is inside the window, so a label never shows without its marks (Property 17 now covers groups, Property 18 is new). A command keyed as Morse adds a `command` tape entry, and the tape prints its name in lower case under its marks, from `command-names.ts`, which the menu labels and announcements also use. `layoutTape` takes each label's measured width (`use-tape-label-widths.ts`, read before paint) so long labels keep clear of their neighbours (Property 14 covers labels of any width). The head's notches are 4 px (`--tape-notch`), the label row is as tall as its type (`min-height: 1em`), and the 48 px demonstration tape uses a 16 px marks row, so every label ends above the bottom notch without any tape changing height.

### Scan highlight geometry (`scan-list.css`, `ScanList.tsx`, `design-language.md`)

The list must stay still while the highlight moves (Requirement 16, conflict 2, approved). The highlight becomes an **inset ring**: drop the `transform: scale(1.02)` and the card's margin-swap, and draw the 4 px brass edge *inside* the item's box (an inset `box-shadow` ring or an inset border that does not change layout), plus the existing pointer mark "▶" and a raised background as the third, non-colour cue (16.4). Every item of one list kind has the same height, text vertically centred whether highlighted or not (16.1, 16.2, 16.3), and the edges of other items stay within 0.5 px when the highlight moves (16.6). The highlight is declared once in `scan-list.css` and used by the Welcome choices, Settings, Phrases, the lesson list, About and the guide end (16.5). `ScanList.tsx`'s header comment is updated from "a slight scale-up" to the inset ring. `design-language.md`'s two lines about the scan-highlight scale-up (Layout, and the Colour rule) are edited to describe the inset ring and the raised background (16.7, 23.5) — the only steering edit besides the `tour` value.

### Screen labels (`SwitchScreenFrame.tsx` + one shared helper)

One rule for the eyebrow, applied in one place (Requirement 17). The rule (17.1): a Screen_Label names the **group or context** a screen sits in, and is shown only when it adds information the title does not; it is never equal to the title compared case-insensitively (17.2). A shared `screenLabel(title, context)` helper returns the eyebrow or null, used by `SwitchScreenFrame` so no screen computes its own (17.3). Concretely: the top Settings screen (title "Settings") shows **no** eyebrow (today it shows "SETTINGS", repeating the title — fixed); a Settings group view (title "Timing") shows "Settings"; Learn while keying (title "First minute · Step 2 of 5") shows "Learn"; the Welcome choices (title "Choose how to begin") show "Using: <source>"; the Tour (title "How Sounder works") shows the `Tour_Progress` region instead of a text eyebrow, and its `N of 4` is the context. The frame drops the `?? "Settings"` fallback and asks the helper. Unit tests check, for every screen and Settings view, that the label follows the rule and differs from the title (17.4).

### Learn code shapes and status (`TargetCode.tsx`, `learn.css`, `learn-views.ts`, `learn-controller.ts`)

- The Target_Code draws each dot at about one third of the target letter's cap height and each dash three dots long (Requirement 18.1), with element spacing in the Tape's proportion (18.2). Today the marks are fixed 18 px/54 px regardless of the 96 px letter. The design sizes the marks from the letter's cap height with a CSS custom property (`--cap-height`) so a dot is ~1/3 of the cap and a dash is three dots, matching the Tape's dot:gap:dash proportion.
- The Learn status reads as one natural sentence naming the letter, its elements and the presses, e.g. "E is one dot. Tap once." with no repeated words (18.3). `learn-views.ts` gains a pure `learnStatusSentence(target)` that composes the sentence from the letter, its code and the gesture count ("Tap once.", "Hold once.", "Tap, tap, tap, tap."), replacing the "Key E." + "E: dot" concatenation. The spoken and live-region text use the same sentence (18.4). The guided first minute keeps its steps, texts and switch path otherwise (18.5).

### The number editor (`NumberEditor.tsx`, `settings.css`)

The value, ruler and preview sit as one group (Requirement 19). The `.number-editor` is changed to size to its content or balance the free space so the group does not float at the top with a large empty area below: on phones and at 1280×800 the empty space below the zone preview is no larger than the gap between the value and the ruler (19.2). The design uses `justify-content: center` within a content-sized inner block (or `margin: auto` on the group) so the cluster is centred in the editor's area, with `gap` constant. The switch path and scan order are unchanged (19.3).

## Data Models

The feature adds in-memory view models and one new persisted store; no existing persisted shape changes.

**In-memory (pure cores):**

- `SceneFrame { tape: Element[]; message: string; keyPressed: boolean; spokenLine: string | null; holdFraction: number | null }` and `Timeline { periodMs; frameAt(elapsedMs); completedFrame }` — the Demonstration and Illustration drawing inputs, in `src/ui/shared/demo-timeline.ts` and `src/ui/tour/illustrations.ts`.
- `TourState { card: 0..3; mode: "first-run" | "replay" }`, `TourGesture`, `TourExit`, `TourResult` — the Tour_Navigator state, in `src/ui/tour/tour-nav.ts`.
- `HintId = "letter" | "word" | "suggestions" | "phrases"`, `HintRecord = Record<HintId, boolean>`, `HintState { record; shown: HintId | null }`, `HintStep` — the Hint_Sequence state, in `src/ui/compose/hint-sequence.ts`.
- `WelcomeSnapshot`, `TourSnapshot` — the connectors' immutable snapshots for `useSyncExternalStore`.
- `LiveAnnouncement { id, text }` — the existing shared announcement shape, reused for the Tour and hint live regions.

**Persisted (new store):** the Hint_Store, in `src/state/hint-store.ts`, through `createValueStore`:

| Key | Storage | Shape | Notes |
|---|---|---|---|
| `sounder:v1:hints` | localStorage | `{ "version": 1, "done": HintId[] }` | New. `empty` is `ALL_DONE`; the App writes `NONE_DONE` for a brand-new operator so a Returning_Device reads all hints done. Newer version freezes the store in memory; damaged data migrates to `ALL_DONE`. Cleared by Reset everything. |

**Unchanged persisted shapes:** `sounder:v1:welcome` keeps `{ version: 1, chosen: "start" | "learn" }` (Requirement 8.9); settings, vocabulary, phrases, learn progress and the offline-note flag are untouched.

**New token:** `--desktop-breakpoint`, `--key-column-width`, `--content-max` in `src/ui/theme.css`, consumed by the shared `desktop-layout.css`.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Each property is implemented by a single fast-check test (minimum 100 runs) tagged `Feature: first-impressions, Property N: <text>`, living beside its module. The shrunk counter-example of any failure is kept as a regression test (`tech.md`).

### Property 1: The tour always offers a way back and a way out

*For all* Tour_Navigator start modes and all sequences of `next`/`skip`/`back` gestures, from every reachable state a `back` gesture reaches the previous card, the Welcome_Screen or Compose, and a `skip` gesture reaches the Welcome_Choices (first-run) or Compose (replay).

**Validates: Requirements 7.3, 7.4, 7.5, 9.3, 20.1**

### Property 2: A tap moves forward by exactly one card or leaves

*For all* Tour_Navigator states, a `next` gesture either advances the card index by exactly one or, on the last card, leaves the Tour, and never skips a card.

**Validates: Requirements 7.1, 7.2, 20.2**

### Property 3: A hold in the first-run tour reaches the welcome choices

*For all* Tour_Navigator states in `first-run` mode, a `skip` gesture produces the `choices` exit.

**Validates: Requirements 7.3, 20.3**

### Property 4: The tour card index stays in range

*For all* sequences of Tour gestures, the Tour_Navigator's card index stays within 0..3.

**Validates: Requirements 7.9, 20.4**

### Property 5: The hint sequence never repeats or over-shows

*For all* sequences of Compose hint events, the Hint_Sequence shows each hint at most once, shows at most one hint at a time, never shows a hint marked done, and shows no hint other than the phrases hint after a `message-spoken` event.

**Validates: Requirements 10.6, 10.7, 10.8, 20.5, 20.6**

### Property 6: The hint store round-trips valid records

*For all* valid hint records, writing the record through the Hint_Store and reading it back through a fresh store over the same storage yields an equal record.

**Validates: Requirements 11.1, 20.8**

### Property 7: The hint store migrates any earlier value

*For all* strings, including arbitrary JSON and damaged text, the Hint_Store's parse yields a valid hint record and never throws.

**Validates: Requirements 11.2, 20.7**

### Property 8: Newer hint data is never overwritten

*For all* Newer_Version_Data placed under the Hint_Store key, opening the store leaves the stored text byte-for-byte unchanged and `persistence()` reports `"memory-only"`.

**Validates: Requirements 11.3, 11.4**

### Property 9: Scenes rest on a complete frame and loop

*For all* elapsed times t within a scene's rest window, `frameAt(t)` equals the scene's `completedFrame`, and for all t, `frameAt(t)` equals `frameAt(t + periodMs)`.

**Validates: Requirements 3.3, 3.4**

### Property 10: Scenes change no field more than three times a second

*For all* scene timelines (the Demonstration and the four Illustrations) and all one-second windows of elapsed time, each `SceneFrame` field changes at most three times within the window.

**Validates: Requirements 3.8, 6.12**

### Property 11: An idle screen holds no frame

*For all* sequences of downs, ups and frames with non-decreasing timestamps on the Welcome and Tour connectors, once the last press is up and the scene has reached its completed frame, no animation frame is queued and none is re-requested.

**Validates: Requirements 1.5, 2.10, 3.9**

### Property 12: Every press gives feedback within one frame

*For all* connector states (Welcome, Tour), a switch-down produces, synchronously before the handler returns, a published snapshot whose `pressStartedAt` is set, with no scene, illustration or hint work on that path.

**Validates: Requirements 2.10, 10.13**

### Property 13: The tree keeps every letter at the minimum size

*For all* content widths in the layout's range and all keyed sequences, every tree node's font size is at least the design minimum, and the existing layout invariants (no overlap, inside bounds, deeper never larger, deterministic, one height per width-and-depth-class) hold with the Deep_Level drawn inside the tree's area.

**Validates: Requirements 14.2, 14.4, 14.6, 14.7**

## Error Handling

- **Blocked or failing storage.** The Hint_Store keeps its record in memory and reports `"memory-only"` from `persistence()` when `localStorage` is absent, a read or write throws, or a newer version is seen, through `createValueStore`'s existing guard (Requirement 11.3, 11.4). Each fallback path carries a one-line "why it is safe" comment, as the other stores do.
- **Damaged or unknown hint data.** `parse` reads only known hint ids and ignores the rest, falling back to `ALL_DONE`, so a corrupt record never crashes Compose and never re-teaches a returning operator (Requirement 11.2).
- **Interrupt mid-press on Welcome or the Tour.** The shared `createSwitchPresses` `onInterrupt` drops the press, stops the sidetone and cancels any pending frame; the Welcome connector keeps the demonstration stopped (it does not resume on an interrupt), and the Tour connector leaves the current card unchanged. No scene restarts under the alarm.
- **No speaking voice or no word list.** Unchanged; the Demonstration and Illustrations never speak, so a missing voice has no effect on them. Compose's existing speech/word-list notices are untouched; the suggestions hint simply never triggers if suggestions never appear.
- **No new runtime failure modes.** The scenes compute frames from the clock and draw real components with fixed inputs; nothing fetches or throws.

## Testing Strategy

### Dual approach

- **Property tests** (fast-check, ≥ 100 runs) cover the thirteen properties above, next to their modules: `tour-nav.property.test.ts` (1–4), `hint-sequence.property.test.ts` (5), `src/state/hint-store.property.test.ts` (6–8), `demo-timeline.property.test.ts` and `illustrations.property.test.ts` (9, 10), `welcome-controller.property.test.ts` and `tour-controller.property.test.ts` (11, 12), and the extended `tree-layout.property.test.ts` (13).
- **Example tests** cover specific flows, render order, copy and edges: the Welcome prompt text as a pure function of `(hasKeyboard, primaryKeyName)`; the keyboard-detection expression; the Welcome/ Tour render order and captions and accessible names; the Screen_Label rule for every screen and Settings view (Requirement 17.4); the hint texts and the Status_Line sharing press text with a hint; the Learn status sentence for several letters; the number-editor spacing at the two sizes; the scan-highlight geometry (same height, centred text); the tape head geometry.

### Property test configuration

Library: fast-check (already a devDependency). Minimum 100 runs per property; each test carries `Feature: first-impressions, Property N: <text>` and references its design property. No new runtime dependency is added; `vite` `server.warmup` (if used to speed the dev server for e2e) is a config-only, dev-only change with no dependency.

### Layering and knip (enforced, not PBT)

- The extended `src/compose/layering.test.ts` scans the Tour_Connector like the other controllers (Requirement 2.5) and checks the Tour_Navigator and Hint_Sequence import nothing from React, the DOM, `src/speech`, `src/state` or `src/app` (2.4), and that new modules take time only from the injected clock/scheduler (no `Date.now`, `performance.now`, `setTimeout`, `requestAnimationFrame`, 2.6).
- `knip` stays clean with no new ignore (2.9); the bundle budget check keeps the initial JavaScript under 200 kB (2.8).

### End-to-end tests (`tests/e2e/`, Space-only on the fake clock — Requirement 21)

New specs, driven by `Space` keydown/keyup on `page.clock` only (21.1):

- **First run (21.2):** a New_Device sees the Demonstration, taps through all four Tour cards, chooses "Try it: a one-minute guide", and reaches the first step of the Learn guide.
- **Hold to choices (21.3):** a hold on the first Tour card reaches the Welcome_Choices.
- **Returning device (21.4):** with a stored choice, the Wake_Press goes straight to Compose.
- **How it works (21.5):** from the More_List, the Tour replays and returns to Compose with the message unchanged.
- **Hints in order (21.6):** the hints appear in order, and no hint other than the phrases hint appears after the first spoken message.
- **Axe (21.7):** colour-contrast axe on the Welcome_Screen, each Tour card and the Welcome_Choices, in Telegraph, High contrast and Paper, with no violations. These run after the scene settles to its completed frame, so resuming real timers does not spin a frame loop (Property 11), keeping them within the 30 s timeout.
- **Key position (21.8):** at 1280×800, the Key_Box on every screen equals Compose's within 1 px, measured with `boundingBox()`.
- **Wake_Helper (21.9):** `wake()` is updated once to take a New_Device through the new first-run path (Demonstration → Tour → choices → Start talking) to Compose, so existing specs that only need to reach Compose keep working through the one helper (Decision 6). Every changed existing assertion (for example `learn-guide.spec.ts` and `App.test.tsx`'s Welcome-choice order and labels) is listed in the Build_Log with its reason (Requirement 2.12, 23.4).

### Visual review loop (Requirement 22, Playwright MCP server)

Each `Visual_Review` captures, with the Playwright MCP server, the Welcome_Screen, each Tour card, the Welcome_Choices, Compose with a hint, Settings, a lesson and About, at the Review_Sizes (390×844 and 1280×800 in Telegraph, 390×844 in High contrast and Paper), inspecting fewer images closely (22.1); checks every captured screen at 360×640 for overflow (22.2); critiques each against `design-language.md` — one focal point, one spacing rhythm, aligned edges and baselines, nothing cramped or empty, the same instrument as Compose (22.3); fixes any problem and runs another round until a round finds none (22.4); and records each round's findings and changes in the Build_Log (22.5). When done, `npm run screenshots` replaces the matching files in `docs/screenshots`, with new files for the Tour and the hint (22.6), and the README screenshot tables list exactly those files (22.7).

### README, build log and steering (Requirement 23)

The README's "The first minute" section describes the Demonstration, the Tour, the Welcome_Choices and the hints as built (23.1); the feature list names them with their modules (23.2); it describes only files that exist and `tools/repository-docs.test.ts` passes (23.3); the storage table lists `sounder:v1:hints` (11.7). The Build_Log has one row per task, including the Requirement 1 measurements and every changed assertion (23.4). `structure.md` gains the `tour` screen value and the `src/ui/tour/` folder, and `design-language.md` gains the inset-ring highlight edit, after the user's confirmation already given (23.5).

### Final verification and closing summary (Requirement 24)

Each task group ends with a green `npm run check` (24.1); the whole work ends with `npm run check` including knip (24.2) and `npm run test:e2e` with no failures and no more skips than at the start (24.3). The Closing_Summary states unit/property/perf/e2e counts and the E2E duration before and after (24.4), what changed on each screen (24.5), and every point the implementer is unsure about (24.6).
