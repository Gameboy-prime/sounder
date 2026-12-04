# Design Document

## Overview

This design resolves the fourteen findings in `docs/reviews/2026-12-03-code-review.md` by moving behaviour that already works into smaller, named modules and by making the layering rules enforce themselves. It changes no `Operator_Experience`: the same screens, text, timing, scan order, sounds and look, with the single exception of the vocabulary newer-version guard (Requirement 11.3). Every `Existing_Test` keeps passing with its `Assertion` unchanged; tests are only moved, split, renamed, or given named helpers that compute the same values.

The design follows the review's "five changes" order, then the remaining findings:

1. Split `Compose_Controller` around a pure `Menu_Navigator`, a `Suggestion_Tracker` and a `Compose_Actions` module (findings 1, 4, 5).
2. Extend `Switch_Presses` for a raw-key channel and add shared `Emitter`/`Announcer` helpers, then move Compose, Phrases and Settings onto them (findings 2, 7).
3. Give Learn and Settings the Navigator-plus-Connector shape, and route the `Keyer_Step` through one `Key_With_Session` (findings 3, 4, 5, 10).
4. Unify the state stores on `Guarded_Storage` and remove the `state → compose` import (findings 6, 12).
5. Add Knip to the check, delete dead code and the path aliases (findings 7, 14).
6. Shared types and fakes, file size, names, comments, catch blocks and tests (findings 8 to 13).

### Research notes

- **Frame loops.** `createSwitchPresses` (`src/ui/shared/switch-presses.ts:68-92`) requests a frame on down and reschedules on up only while `wantsFrames()` is true, but it does **not** cancel an already-queued frame on up. `phrases-controller.ts:220-226` does cancel (`frameCancel?.()` after `playSounderUp`). `compose-controller.ts` and `settings-controller.ts` match `createSwitchPresses` (no cancel). This is the `Frame_Cancel_Decision`; it is settled below.
- **Keyer step.** `compose-controller.ts:443-448` and `learn-controller.ts:238-242` both run `session.timing(source)` → `keyerReduce` → `session.setAdaptive`. `src/compose/session.ts` has no keyer step today.
- **Layering.** `src/compose/layering.test.ts` asserts `src/compose` imports only `src/engine` and itself (line 32-40), `src/state` does not import `src/ui` or React (line 57-63), and only `.tsx` files under `src/ui` are scanned for direct `keyerReduce`/`scanReduce`/`classifyPress` calls (line 72-79). Controllers (`*-controller.ts`) are not scanned, and `state → compose` is not forbidden. `src/state/vocabulary.ts:11-13` and `src/state/vocabulary-store.ts:15` import from `src/compose/suggest`.
- **Vocabulary import graph** (grep of `src/**/*.{ts,tsx}` on commit 24c1567):
  - Production users of the word helpers in `src/compose/suggest/tokens.ts`: `suggest.ts` uses `WORD_TOKEN`, `endsSentence` and `normaliseWord`; `word-index.ts` uses `WORD_TOKEN`; `tokens.ts` itself uses `WORD_TOKEN` in `finishedWord` and `checkShorthandEntry`; `learn.ts` uses `endsSentence`, `hasLetter` and `normaliseWord`; `src/compose/composer.ts` uses `currentToken` and `finishedWord`.
  - `extractLearning` (`learn.ts`) and `checkShorthandEntry`/`ShorthandFormatError` (`tokens.ts`) have one production user outside `src/compose/suggest`: `src/state/vocabulary.ts` (and the type in `src/state/vocabulary-store.ts`).
  - So `normaliseWord`, `endsSentence` and `WORD_TOKEN` are needed in production by both `src/compose/suggest` and the vocabulary reducers. They cannot be split without a second copy.
  - `src/compose/layering.test.ts:32-40` allows `src/compose` to import only `./…` and `../engine…`, so it cannot import `src/state`, `src/data` or `zustand`. `layering.test.ts:43-55` is stricter for `src/compose/suggest`: each file may import only `./<file>` in the same folder, so the suggest files cannot import even `src/engine`. Moving the shared helpers to any other folder, including a leaf in `src/engine`, would mean weakening that existing test, which Requirement 2.4 and `tech.md` forbid.
  - `createVocabularyStore(storage?)` is called with a single storage argument (or none) by `src/app/services.ts:97`, `src/state/vocabulary-store.test.ts` (4 calls), `src/state/vocabulary.property.test.ts` (2), `src/ui/compose/test-helpers.ts:200`, `src/ui/compose/suggestion-service.test.ts` (2) and `src/ui/phrases/phrases-controller.test.ts:83`. No caller passes `limits`. `addShorthand` and `listShorthand` have no production caller outside the store.

  These facts shape Decision 3 below.
- **Knip.** Checked against the current knip docs (context7 `/websites/knip_dev`, [knip.dev configuration](https://knip.dev/overview/configuration) and [reference](https://knip.dev/reference/configuration)); the latest release is 6.51.0 (`npm view knip version`). Knip looks for `knip.json`, `knip.jsonc`, `.knip.json`, `.knip.jsonc`, `knip.ts`, `knip.js`, `knip.config.*` or `package.json#knip`. Root-level `entry` and `project` replace the defaults rather than merge with them. `ignore`, `ignoreFiles`, `ignoreDependencies` and `ignoreIssues` exist, and none has a per-entry "reason" field. Test-runner and bundler plugins (Vitest, Vite, Playwright, ESLint) add their own entry patterns from their config files when the dependency is present, so the Knip_Config lists mainly the entry points no plugin finds.
- **Comments in `knip.json`.** The docs describe comments and trailing commas only for JSONC files and point those at `schema-jsonc.json`. They do not say whether `knip.json` accepts comments, so this was tested. In a scratch project outside the repository, knip 6.51.0 loaded a `knip.json` holding `//` comments at the top level and inside an `ignore` array. It reported the expected unused export, and its configuration hint named `knip.json → ignore`, which shows the commented file was parsed. Prettier 3.10.1 with this repository's `.prettierrc` infers the `json` parser for `knip.json`, keeps the comments, and `prettier --check` passes. `.prettierignore` does not exclude the root, so `npm run format:check` covers `knip.json`. ESLint lints only `**/*.{ts,tsx}` (`eslint.config.ts:10`), so it does not read the file. Comment support in `knip.json` is observed behaviour, not documented behaviour; the pinned version and the `knip` step in `npm run check` would expose any change at upgrade time.

### Decisions (resolving the open items in requirements.md)

**Decision 1 — Frame_Cancel_Decision: cancel the pending frame on switch-up when the screen wants no frames.** `createSwitchPresses` will, on every up, cancel any queued frame and then call `schedule()`, which re-requests a frame only when a press is down or `wantsFrames()` is true.

*Reason.* This is the behaviour `phrases-controller.test.ts:44-47` already asserts (`scheduler.pending` is `0` after the up of a down-only press). The current `createSwitchPresses` leaves a stray queued frame after up, which would make that assertion fail once Phrases moves onto the shared helper. The cancel-then-reschedule order keeps Compose's "at most one while pending" assertion (`compose-controller.test.ts:49-60`): after an up that leaves a waiting letter, `wantsFrames()` is true, so exactly one frame is re-requested. No screen holds a frame it does not want, which matches one-switch.md rule 8 (nothing runs while idle) and the stuck-press intent. No `Existing_Test` asserts a leftover queued frame after up. Recorded in: this design, the `switch-presses.ts` header comment, the `Resolution_Section` (finding 2), and the `Build_Log`.

**Decision 2 — vocabulary newer-version guard is safe to add.** `vocabulary-store.test.ts` and `vocabulary.property.test.ts` were read in full. Neither stores a version higher than `VOCABULARY_VERSION` (1) nor asserts that newer data is overwritten; the only version cases are a version-0 migration (`vocabulary-store.test.ts:43-57`) and version-1 writes. Adding the guard therefore changes behaviour only for genuinely newer stored data and breaks no `Assertion`. The behaviour change is the one exception allowed by Requirement 2.1. No open question remains for the user here.

**Decision 3 — the vocabulary store stays a Zustand `persist` store in `src/state` and receives the vocabulary rules from `src/compose` as a parameter.** The pure vocabulary model (data types, reducers, serialiser, sanitiser) moves to `src/compose/vocabulary.ts`, beside the word helpers it uses. `createVocabularyStore` stays in `src/state/vocabulary-store.ts` with Zustand `persist`, now over `guardedStorage`, and takes a `rules` argument instead of importing the reducers. `src/app/vocabulary.ts` binds the two. No steering line changes.

Options compared, against the research facts above:

| Option | `tech.md` (Zustand persist for vocabulary) | `structure.md` (`state/` holds the vocabulary store; arrows) | Requirement 12 and the existing layering tests | One copy of each helper |
|---|---|---|---|---|
| (a) Plain non-Zustand store in `src/compose`, storage injected (the previous plan) | Deviates | Deviates: the persisted store leaves `state/`, and storage envelope code enters `compose/`. Also contradicts the requirements glossary, which defines a Persisted_Store as a store in `src/state` | Met | Met |
| (b) Reducers and word helpers move into `src/state/vocabulary-tokens.ts` | Met | Met | Fails. `suggest.ts` and `word-index.ts` need `normaliseWord`, `endsSentence` and `WORD_TOKEN`, and `src/compose` cannot import `src/state` | Fails unless the three helpers are copied, which breaks Requirement 12.2 |
| (b′) Word helpers move to a leaf both may import (a new file in `src/engine`, or `src/data`) | Met | Stretches `engine/` beyond "Morse codec, press classification, adaptive timing, keyer and scan" | Fails. `layering.test.ts:43-55` allows `src/compose/suggest` files to import only `./<file>`, and `src/compose` may not import `src/data`. Passing would mean weakening an existing test | Met |
| (c) Zustand store stays in `src/state` and takes the rules as a parameter; model in `src/compose`; bound in `src/app` | Met | Met: the persisted store and its key stay in `state/`, the logic sits in `compose/`, and `app` wires them as it already wires every service | Met, with no existing test weakened | Met: every helper stays in `src/compose/suggest` |
| (d) Zustand store moves to `src/app`, over the compose model | Met | Deviates: the vocabulary store leaves `state/`, which `structure.md` names as the home of the persisted stores | Met | Met |

Option (c) is the only one that meets every constraint, so it is chosen. Its cost is one generic `rules` parameter and a short binding module.

Shape of option (c):

- **`src/compose/vocabulary.ts`** (moved from `src/state/vocabulary.ts`, logic unchanged): `VocabularyState`, `VocabularyData`, `CountEntry`, `VocabularyLimits`, `DEFAULT_LIMITS`, `MAX_LEARNED_WORDS`, `MAX_WORD_PAIRS`, `EMPTY_VOCABULARY`, `enforceLimits`, `learnFromText`, `clearLearned`, `addShorthandEntry`, `removeShorthandEntry`, `serialiseVocabulary` and `sanitiseVocabulary`. It imports `./suggest/learn` and `./suggest/tokens`, which the compose rule allows (`./…`). It adds `createVocabularyRules(limits = DEFAULT_LIMITS)`, which returns the rules object below, and `vocabularyCounts(state)`, the map-building that `getView` does today.
- **`src/state/vocabulary-store.ts`**: keeps `persist` and `createJSONStorage`. It now persists through `guardedStorage(resolved, VOCABULARY_VERSION, flags)` and gains `persistence()`. It owns `VOCABULARY_KEY` and `VOCABULARY_VERSION`, because the key namespace belongs to the state layer. `safeStorage` and the local `resolveStorage` copy are deleted. It imports only `zustand` and `./guarded-storage`. Because the state layer may not import compose types, the store is generic over the rules' types:

  ```ts
  export interface VocabularyRules<State, Data, ShorthandError extends string> {
    readonly empty: State;
    sanitise(persisted: unknown): State;
    serialise(state: State): Data;
    learn(state: State, spokenText: string): State;
    clearLearned(state: State): State;
    hasLearned(state: State): boolean;
    addShorthand(state: State, key: string, expansion: string):
      | { ok: true; state: State }
      | { ok: false; error: ShorthandError };
    removeShorthand(state: State, key: string): State;
    counts(state: State): Omit<VocabularyView, "revision">;
  }
  export function createVocabularyStore<State, Data, ShorthandError extends string>(
    rules: VocabularyRules<State, Data, ShorthandError>,
    storage?: Storage | null,
  ): VocabularyStore<ShorthandError>;
  ```

  `VocabularyView` and `VocabularyStore` (with `persistence()` added and a `ShorthandError` type parameter defaulting to `string`) stay declared here, because `src/ui` already imports them from `src/state`.
- **`src/app/vocabulary.ts`** (new, about 10 lines): `createVocabulary(storage?)` returns `createVocabularyStore(createVocabularyRules(), storage)`. `src/app/services.ts:97` calls it in place of `createVocabularyStore()`.
- **Test call sites.** The UI tests that build a store today call `createVocabularyStore(memoryStorage())`. They switch to `createTestVocabularyStore(storage = memoryStorage())` in Shared_Test_Helpers, which makes the same `createVocabularyStore(createVocabularyRules(), storage)` call. This is a named setup helper that produces the same store, as Requirement 2.5 allows. `src/ui` tests cannot import `src/app`, so this one-line binding exists once for production and once for tests.
- **Store tests move to the layer that may import both.** `src/state/vocabulary-store.test.ts` and the store-based cases of `src/state/vocabulary.property.test.ts` (`storeWith`, the `listShorthand` properties) move to `src/app/vocabulary.test.ts` and `src/app/vocabulary.property.test.ts`, next to the binding they exercise. The pure reducer properties move to `src/compose/vocabulary.property.test.ts`, next to the reducers. After the move, no file in `src/state`, test or production, imports `src/compose`. Today `vocabulary.property.test.ts` does, so the move satisfies Requirement 12.1 literally. Assertions are unchanged; only import paths and the store-building helper change.
- **Envelope.** Zustand `persist` with `createJSONStorage` still writes `{ "state": { words, pairs, shorthand, tick }, "version": 1 }` under `sounder:v1:vocabulary`, through the same `partialize`, `migrate` and `merge` steps (now calling `rules.sanitise` and `rules.serialise`). The stored bytes and every vocabulary test assertion are unchanged.

**Decision 4 — glossary names.** Spec glossary names with underscores (Number_Editor, Key_Capture, Switch_Check, Hold_Meter, Stop_Button, Lesson_List) stay in the spec documents. In source comments and test names they are written as plain words ("number editor", "key capture"). No new term is added to `structure.md`'s vocabulary.

### Points to confirm

1. **No steering conflict remains.** Decision 3 keeps Zustand `persist` for vocabulary (`tech.md`, Stack table), keeps the vocabulary store in `state/` (`structure.md`, Project structure), and needs no change to any steering line. One note on reading `structure.md`: its ASCII layering diagram draws `state` under `compose` with a `^`. Requirement 12 forbids `state → compose`, which is at least as strict as any reading of that diagram, so the design needs no edit there. If the diagram was meant to permit `state → compose`, a clarifying edit would be the helper's call, not this spec's.
2. **Comments in `knip.json` rely on observed behaviour.** Knip 6.51.0 and Prettier 3.10.1 both accept them (see research notes), but the knip docs document comments only for `knip.jsonc`. Editors built on VS Code treat a `.json` file as strict JSON and may underline the comments; that affects only editor display, not `npm run check`.
3. **Vocabulary store tests move to `src/app`.** They test the store bound to the real rules, and `src/app` is the only layer that may import both `src/state` and `src/compose`. The alternative is to keep them in `src/state` importing `src/compose` from test code, which Requirement 12.1 read literally forbids.

### Requirements follow-up

These are notes for the requirements document. This design does not edit `requirements.md`.

- **Knip file name.** `requirements.md` already says `knip.json` (Decision 6 and the Knip_Config glossary entry) and never says `knip.jsonc`. No follow-up is needed.
- **Decision 4 in `requirements.md`** offers two places for the vocabulary helpers: `src/state/vocabulary-tokens.ts`, or the vocabulary reducers in `src/compose`. This design takes the second, with the Zustand store kept in `src/state` and given the rules as a parameter (Decision 3). The requirement's wording still holds ("nothing in `src/state` imports `src/compose`"). Its text could name the chosen option and record that the `src/state/vocabulary-tokens.ts` route fails on `src/compose/suggest` needing the same helpers.

## Architecture

The import arrows of `structure.md` are unchanged and are now enforced for controllers and for `src/state`:

```mermaid
graph RL
  app --> ui
  app --> compose
  app --> state
  ui --> compose
  ui --> speech
  ui --> state
  compose --> engine
  input --> engine
  speech --> engine
  state --> engine
  ui --> input
  compose --> input
```

Every screen controller becomes a **Connector** over pure **Navigators**, shared **Switch_Presses**, shared **Emitter**/**Announcer** helpers, the **Key_With_Session** step on the session, and the injected services. The controller holds only wiring; the view rules live in pure modules with their own tests.

```mermaid
graph TD
  subgraph "per screen"
    Controller["*-controller.ts (Connector, <= 300 lines)"]
    Nav["*-nav.ts (pure Navigator): view x gesture x context -> next view + Effects"]
    Controller -->|press gestures| Nav
    Nav -->|Effects| Controller
  end
  Controller --> Presses["shared/switch-presses.ts"]
  Controller --> Emit["shared/emitter.ts (Emitter, Announcer)"]
  Controller --> KWS["compose/session.ts keyWithSession"]
  Controller --> Services["speaker, sound, settings, stores"]
```

## Components and Interfaces

### Finding 1, 4, 5 — Compose split

**Before:** `compose-controller.ts` is 766 lines: keyer wiring, the menu state machine, menu view building, suggestion memoising and announcing, menu actions (with the `choiceAnnouncement` and `pendingNavigation` side channels), press/frame handling, settings application and three listener sets.

**After (module map, approximate lines):**

| Module | Role | Lines |
|---|---|---|
| `src/ui/compose/menu-nav.ts` (new) | `Menu_Navigator`: pure reducer over `{ open, scan, confirming, submenu, savedIndex }`, producing the next state, the `MenuView`, and `MenuEffect[]` | ~180 |
| `src/ui/compose/suggestion-tracker.ts` (new) | `Suggestion_Tracker`: compute, memoise by `{ message, list }`, build the suggestions announcement | ~70 |
| `src/ui/compose/compose-actions.ts` (new) | `Compose_Actions`: implements `ComposeControllerActions`, returning outcomes as values | ~80 |
| `src/ui/compose/compose-controller.ts` | Connector: wires `Menu_Navigator`, `Suggestion_Tracker`, `Compose_Actions`, `Switch_Presses`, `keyWithSession`, services | ~190 |
| `src/ui/compose/compose-controller-types.ts` (new, optional) | the exported snapshot/view types if the controller would exceed 200 lines with them | ~60 |

**`Menu_Navigator` (pure, imports only `../../engine` for `scanReduce` and local types):**

```ts
export interface MenuState {
  readonly open: boolean;
  readonly scan: ScanState;          // { listLength, index }
  readonly confirming: MenuItem | null;
  readonly submenu: MenuItem | null;
  readonly savedIndex: number;
}
export interface MenuContext {
  readonly items: readonly MenuItem[];     // the frozen top list for this open
  readonly twoSwitch: boolean;
}
export type MenuGesture = "open" | "next" | "choose" | "back";
export type MenuEffect =
  | { readonly type: "announce"; readonly text: string }
  | { readonly type: "run-action"; readonly item: MenuItem }
  | { readonly type: "sound"; readonly cue: "menuOpened" | "itemChosen" }
  | { readonly type: "closed" };
export interface MenuResult {
  readonly state: MenuState;
  readonly effects: readonly MenuEffect[];
  readonly view: MenuView;
}
export const INITIAL_MENU_STATE: MenuState;
export function menuReduce(state: MenuState, gesture: MenuGesture, context: MenuContext): MenuResult;
export function menuView(state: MenuState, context: MenuContext): MenuView;
```

The navigator carries out the `open`, `next`, `choose`, `back`, leave-confirmation and leave-submenu transitions and returns a `run-action` effect naming the chosen `MenuItem`; the Connector runs the item's `action` against `Compose_Actions` and then applies the returned outcome (see finding 4). The navigator imports nothing from React, the DOM, `src/speech`, `src/state` or `src/app` (Requirement 3.6).

**No side channels (finding 4).** `Compose_Actions` methods return an outcome instead of setting `choiceAnnouncement`/`pendingNavigation`:

```ts
export type ActionOutcome =
  | { readonly type: "none" }
  | { readonly type: "announce-override"; readonly text: string }  // replaces "<item>. Menu closed."
  | { readonly type: "navigate"; readonly target: NavigationTarget };
export interface ComposeActions {
  applyCommand(command: CommandCode | "clear-confirmed"): ActionOutcome;
  closeMenu(): ActionOutcome;
  acceptSuggestion(s: AcceptedSuggestion): ActionOutcome;
  clearLearnedWords(): ActionOutcome;
  navigate(target: NavigationTarget): ActionOutcome;
  raiseAlarm(): ActionOutcome;
}
```

The Connector plays the "item chosen" cue, closes the menu via the navigator, publishes the closed snapshot, then (for a `navigate` outcome) notifies navigate listeners — the exact order the current `finishChoice` guarantees (Requirement 4.4). A stale `acceptSuggestion` returns `announce-override "That suggestion no longer fits. Menu closed."` (4.5); `clearLearnedWords` returns `announce-override "Learned words cleared. Menu closed."` and sets the `learned-cleared` notice (4.6).

**`Suggestion_Tracker`:**

```ts
export interface SuggestionTracker {
  views(message: string): readonly SuggestionView[];              // memoised by { message, list }
  announcementFor(message: string): { key: string; text: string | null };
}
export function createSuggestionTracker(service?: SuggestionService): SuggestionTracker;
```

With no service wired it reports no suggestions and no announcement (Requirement 5.3). The Connector joins the suggestions text to the letter announcement in the same `Announcer` update, reproducing today's `announceSuggestions` behaviour (5.2).

### Finding 2, 7 — shared press handling, emitters, announcers

**`Switch_Presses` extension (Requirement 6.2).** Add an optional second source of down/up events (the `Raw_Key_Channel`) that feeds the same feedback and frame path:

```ts
export interface RawPressSource {
  /** Subscribes raw down/up; returns unsubscribe. Each event carries a code and a timestamp. */
  subscribe(handlers: { onDown(code: string, at: number): void; onUp(code: string, durationMs: number, at: number): void }): () => void;
}
export interface SwitchPressesDeps {
  readonly hub: ComposeHub & Partial<Pick<ScreenHub, "onInterrupt">>;
  readonly clock: Clock;
  readonly scheduler: Scheduler;
  readonly sound: SoundService;
  readonly rawKeys?: RawPressSource;        // new: Settings' Raw_Key_Channel
}
```

The raw channel shares one `press` slot and the same `ensureRunning → startSidetone → playSounderDown → changed()` sequence on down and `stopSidetone → playSounderUp` on up (6.5). A raw handler returns a `FinishedRawPress { code, durationMs, upAt }` to its own callback so Settings can classify it. The `FinishedPress` type and the new in-progress `Press` type live here (Requirement 15.3). Decision 1 (cancel-on-up) is implemented here and documented in the header.

**`Emitter`/`Announcer` (`src/ui/shared/emitter.ts`, new, ~45 lines):**

```ts
export interface Emitter<T> {
  subscribe(listener: (value: T) => void): () => void;
  emit(value: T): void;                     // calls listeners captured at the start of the call
}
export function createEmitter<T = void>(): Emitter<T>;
export interface Announcer {
  announce(text: string): LiveAnnouncement; // id one greater than the previous
  current(): LiveAnnouncement;
}
export function createAnnouncer(initialText?: string): Announcer;
```

`emit` iterates a snapshot (`[...listeners]`) so a listener that unsubscribes mid-emit still sees the rest of that emit finish (Requirement 7.2). Every controller and the scan-screen controller replace their hand-written `Set`s and `announce` counters with these (7.5, 7.6). The module imports nothing from React or the DOM (7.7); `LiveAnnouncement` is the shared type from finding 8.

### Finding 3 — Learn navigator and lesson events

**Before:** `learn-controller.ts` is 379 lines mixing the view machine, keyer-to-lesson translation, an ad-hoc scan list and progress saving, with `as LearnView` casts and a hard-coded `["Start talking","Lessons","Close"]`.

| Module | Role | Lines |
|---|---|---|
| `src/ui/learn/learn-nav.ts` (new) | `Learn_Navigator`: pure reducer for the `list` and `guide-end` views using `scanReduce`, labels read from `learn-views.ts` | ~90 |
| `src/ui/learn/keyer-to-lesson.ts` (new) | `Lesson_Event_Mapper`: `lessonEventFor(output): LessonEvent | "alarm" | null` | ~30 |
| `src/ui/learn/learn-controller.ts` | Connector over `Learn_Navigator`, `Lesson_Event_Mapper`, `keyWithSession`, `Switch_Presses`, `Emitter`, `Announcer` | ~210 |

A `withGuidance(view, text)` helper in `learn-views.ts` replaces the two `as LearnView` casts, handling both the guide and a lesson (Requirement 8.4).

### Finding 4 — Settings checks and timing guard

**Before:** `settings-controller.ts` is 360 lines with 13 `let`s and two input channels; `syncChecks`, `stop` and the nav's `back` each change enabled sources.

| Module | Role | Lines |
|---|---|---|
| `src/ui/settings/settings-checks.ts` (new) | `Settings_Checks`: owns `rawKeys`, `rawDownAt`, switch-check progress and the enabled-sources changes; `enter(view)`, `leave()`, `onRawDown`, `onRawUp` | ~110 |
| `src/ui/settings/timing-guard.ts` (new) | `Timing_Guard`: owns the adaptive snapshot and the editor timing | ~50 |
| `src/ui/settings/settings-controller.ts` | Connector over `settings-nav.ts`, `Settings_Checks`, `Timing_Guard`, `Switch_Presses` (with the raw-key channel), `Emitter`, `Announcer` | ~200 |

`Settings_Checks` restores enabled sources from stored settings on leave/stop from one code path (Requirement 9.3), removing the duplicate in `stop()`.

### Finding 5, 10 — one pattern and the keyer step

**`Key_With_Session` (`src/compose/session.ts`, new export):**

```ts
export function keyWithSession(
  session: Session,
  keyer: KeyerState,
  event: KeyerEvent,
  source: SwitchSource,
): { keyer: KeyerState; outputs: readonly KeyerOutput[] };
```

It reads `session.timing(source)`, calls `keyerReduce`, stores the returned adaptive state with `session.setAdaptive`, and returns the new keyer state and outputs (Requirement 10.1). Compose and Learn both call it (10.2). `session.ts` stays pure (no clock); `keyWithSession` adds ~12 lines, keeping `session.ts` under 300.

**Layering_Test extension (Requirement 10.5, 10.6, 12.1, 12.3):** add, in `src/compose/layering.test.ts`:

- scan every `src/ui/**/*-controller.ts` (not only `.tsx`) for direct `decode|classify|classifyPress|effectiveTiming|keyerReduce|scanReduce` calls, naming the offending file. Controllers reach the keyer only through `keyWithSession` and gestures only through `scanGesture`/`menuReduce`/`scanReduce`-backed navigators. (The navigators themselves are `*-nav.ts`, not `*-controller.ts`, and may call `scanReduce`.)
- assert no file in `src/state`, production or test, imports `src/compose` (a `from "...compose..."` match fails and names the file). Requirement 12.3 asks for production files; including tests matches the literal wording of 12.1 and holds once the vocabulary store tests move to `src/app` (Decision 3).
- leave the existing `src/compose` and `src/compose/suggest` import rules (`layering.test.ts:32-55`) exactly as they are. Decision 3 needs no change to either.

### Finding 6, 11, 12 — one storage path

**`Guarded_Storage` additions (`src/state/guarded-storage.ts`):** keep the single `resolveStorage` (Requirement 11.1) and add a `Value_Store_Helper` for single-value stores:

```ts
export interface ValueStore<T> {
  get(): T;
  set(next: T): void;
  clear(): void;
  persistence(): Persistence;
}
export function createValueStore<T>(options: {
  key: string;
  version: number;
  storage: Storage | null;
  parse(raw: string | null): T;            // migration + sanitise; never throws
  serialise(value: T): string;             // writes { version, ... }
  empty: T;
}): ValueStore<T>;
```

`welcome-choice-store.ts`, `learn-progress-store.ts` and `offline-note-store.ts` are rewritten over `createValueStore` (Requirement 11.5), gaining a uniform `persistence()` (11.6, 19.2). The three hand-rolled `resolveStorage`/`try-catch` copies are deleted (Requirement 11.1, finding 6).

**Vocabulary (Decision 3).** The pure model moves from `src/state/vocabulary.ts` to `src/compose/vocabulary.ts`, with `createVocabularyRules(limits)` and `vocabularyCounts(state)` added. `src/state/vocabulary-store.ts` stays in place as a Zustand `persist` store that takes `rules` as its first argument and persists through `guardedStorage(resolved, VOCABULARY_VERSION, flags)`. That gives vocabulary the newer-version guard (11.3, Decision 2) and a `persistence()` built with `persistenceOf` (11.6). `safeStorage` and the store's own `resolveStorage` copy are deleted (11.1, 11.2). The new `src/app/vocabulary.ts` binds rules and store, and `src/app/services.ts` calls it. `src/state/index.ts` keeps exporting `createVocabularyStore`, `VocabularyRules`, `VocabularyStore` and `VocabularyView`, and drops the reducer re-exports. `src/compose/index.ts` exports `createVocabularyRules` and the vocabulary types its importers need, trimmed by Knip like every other barrel (14.5).

| Module | Role | Lines |
|---|---|---|
| `src/compose/vocabulary.ts` (moved) | Vocabulary data types, reducers, serialiser, sanitiser, `createVocabularyRules`, `vocabularyCounts`; imports `./suggest/learn` and `./suggest/tokens` | ~250 |
| `src/state/vocabulary-store.ts` | Zustand `persist` store over `guardedStorage`, generic over `VocabularyRules`; owns `VOCABULARY_KEY` and `VOCABULARY_VERSION`; adds `persistence()` | ~120 |
| `src/app/vocabulary.ts` (new) | `createVocabulary(storage?)`: binds `createVocabularyRules()` to `createVocabularyStore` | ~10 |
| `src/ui/shared/test-helpers.ts` | `createTestVocabularyStore(storage = memoryStorage())` for UI tests, which cannot import `src/app` | +5 |

### Finding 7, 14 — Knip and dead code

**`knip.json`**, at the repository root. Knip 6.51.0 parses `//` comments in `knip.json` (see research notes), so every ignore carries its one-line reason as a `//` comment on the line directly above the entry (Requirement 13.5). The `$schema` points at knip's JSONC schema, which the knip docs pair with commented config. The URL is read only by editors, never at runtime.

```json
{
  "$schema": "https://unpkg.com/knip@6/schema-jsonc.json",
  "entry": [
    "src/app/main.tsx",
    "tools/icons/generate-icons.mjs",
    "tools/word-list/build-word-list.mjs",
    "tools/check-bundle-budget.mjs",
    "tools/check-pwa-build.mjs",
    "tools/hooks/offline-guard.mjs",
    "tools/hooks/write-guard.mjs"
  ],
  "project": ["src/**/*.{ts,tsx}", "tests/**/*.ts", "tools/**/*.{ts,mjs}"]
}
```

The design expects no ignores. If implementation finds a real false positive (Decision 6 in `requirements.md`), it is added in this form and nowhere else:

```json
  "ignoreDependencies": [
    // Reason: <one line: why knip cannot see this use>
    "<package>"
  ]
```

The Vitest, Vite, Playwright and ESLint plugins add their test and config entry patterns from `vitest.config.ts`, `vite.config.ts`, `playwright.config.ts` and `eslint.config.ts`, so unit, property, perf and end-to-end tests and their helpers are entries without being listed. `tests/**/*.ts` is in `project` so that unused exports in the end-to-end helpers are reported too (13.2). `ignoreExportsUsedInFile` is not set, because it would hide exactly the same-file-only exports that Requirement 14.2 removes: the `export` keyword is dropped from names used only in their own file (`withUnit`, `targetView`, `isAllowed` and the others Knip lists). No worker entry exists in the repository today, so none is listed. `knip` is added as an exact-pinned devDependency (`"knip": "6.51.0"`, 13.1), and `npm run check` gains a final step (13.3): `tsc --noEmit && eslint . && npm run format:check && npm run test && knip`. `npm run format:check` covers `knip.json`, and Prettier 3.10.1 keeps its comments and passes it.

**Dead code (Requirement 14).** Delete `src/ui/compose/index.ts` and `src/ui/phrases/index.ts` (unused) and import both screens by deep path, so `App.tsx` uses one import style (14.6); or keep barrels everywhere — the design chooses **deep-path for compose and phrases to match the existing `App.tsx` deep imports** and trims the other barrels (`state`, `speech`, `compose/suggest`, `ui/alarm`) to names imported from outside their folder (14.5). Drop the `export` keyword from same-file-only names; delete the unused test helpers listed in Requirement 14.3; give `src/compose/test-helpers.ts` one name per value (remove the `visibleCharacterArb` alias, 14.4). Delete the `@engine`…`@app` path aliases from `tsconfig.json`, `vite.config.ts` and `vitest.config.ts` (14.7). The engine/input public export lists checked by `layering.test` stay unchanged (14.8).

### Finding 8, 9 — shared types, file size

- `LiveAnnouncement` (from `src/ui/shared/LiveRegion.tsx`) replaces `Announcement`; `Announcement` is deleted (Requirement 15.1).
- `WallClock` moves to `src/ui/shared/wall-clock.ts` (15.2); the `compose-controller`/`phrases-controller` re-exports go.
- The in-progress `Press` type is declared once in `switch-presses.ts` (15.3); the three controller copies go.
- Stale `ComposeHub`/`ScreenHub` re-exports from `compose-controller.ts` are removed (15.4).
- Navigator result/input/initial-view names are made distinct (`MenuResult`, `PhrasesNavResult`, `SettingsNavResult`, `LearnNavResult`) or hoisted to shared scan types in `src/ui/shared` (15.5).
- Fakes shared by more than one screen (`createFakeScreenHub`, the fake sound, `createFakeClock`, `createFakeScheduler`) move to `src/ui/shared/test-helpers.ts` (15.6); no screen's test helpers import another screen's (15.7).

**File size (Requirement 16.3).** After the splits, all controllers are ≤ 300 lines. Remaining `Long_File` decisions:
- `phrases-nav.ts` (338) and `settings-nav.ts` (316): keep, with a one-line header reason (a single screen's navigator kept whole so one file holds all of its transitions).
- `settings-model.ts` (319), `settings-views.ts`: keep with a header reason (the complete settings table in one place).
- `keyer.ts` (334): keep with a header reason (the keyer reducer is one state machine; splitting `gap`/`tick` would scatter the timing rules the property tests pin). 16.4: property tests unchanged.
- `sound-service.ts` (303): keep with a header reason (one audio context owns the sidetone, cues and alarm hook; splitting would share the context across modules). 16.4: sound tests unchanged.

### Finding 10, 11, 12 — names, comments, catch blocks

- Rename `ctx` → `context` in the settings/phrases navigators, `ctx` → `audio` in `sound-service.ts`, `cur` → `current` in `keyer.ts`, `cb` → `candidateB` in `rank.ts`, single-letter `v` → `view` (Requirement 17).
- Remove "as before" and spec numbers from comments; rewrite the `alarm-controller.ts` and `settings-controller.ts` headers to say *why* only (Requirement 18.1–18.5); rename the one test containing "as before" (18.6).
- Add a one-line "why it is safe" comment to every `Fallback_Catch` the review lists (Requirement 19.1, 19.3); the welcome/offline failure now surfaces through `persistence()` (19.2).

## Data Models

No persisted shape changes. The envelopes stay byte-compatible:

- `sounder:v1:settings` — unchanged (Zustand persist).
- `sounder:v1:phrases` — unchanged (`guardedStorage`).
- `sounder:v1:vocabulary` — the Zustand `persist` envelope `{ "state": { words, pairs, shorthand, tick }, "version": 1 }`, unchanged. The same Zustand store in `src/state` still writes it, now through `guardedStorage`, with the serialiser from `src/compose/vocabulary.ts` keeping the canonical tuple ordering.
- `sounder:v1:welcome` — `{ "version": 1, "chosen": "start"|"learn" }`, now via `createValueStore`.
- `sounder:v1:learn` — `{ "version": 1, "progress": {...} }`, now via `createValueStore`.
- `sounder:v1:offline-ready-seen` — the string `"1"`, now via `createValueStore` (version-less value modelled as a `parse`/`serialise` pair).

`VocabularyState`, `VocabularyData`, `CountEntry` and `VocabularyLimits` move verbatim to `src/compose/vocabulary.ts`. `VocabularyRules`, `VocabularyStore` and `VocabularyView` are declared in `src/state/vocabulary-store.ts`; the store is generic over the rules' state, data and shorthand-error types, so `src/state` names no compose type. `MenuState`, `MenuEffect`, `ActionOutcome`, `MenuView` are new in-memory view models (above). `LiveAnnouncement { id, text }` is the one announcement shape. `FinishedPress` and the in-progress `Press` are the one press shape, in `switch-presses.ts`.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Each property is implemented by a single fast-check property test (minimum 100 iterations) tagged `Feature: code-health, Property N: <text>`, living beside the module it covers.

### Property 1: Menu scan stays in bounds

*For all* menu item lists and all sequences of open/next/choose/back gestures, after every step the `Menu_Navigator`'s scan index is within the bounds of the list currently shown (the top list, a submenu, or the two-item confirmation).

**Validates: Requirements 3.8**

### Property 2: Menu scan wraps

*For all* menu item lists and any starting highlighted item, applying as many `next` gestures as the shown list has items returns the `Menu_Navigator` to the item it started on.

**Validates: Requirements 3.9**

### Property 3: One way back from an open menu

*For all* `Menu_Navigator` states with the menu open, a `back` gesture performs exactly one of: leave the confirmation, leave the submenu, or close the menu.

**Validates: Requirements 3.10**

### Property 4: Menu behaviour is preserved

*For all* sequences of next/choose/back gestures over any frozen menu item list, the `Compose_Controller` built on the `Menu_Navigator` produces the same ordered sequence of highlighted indices, announcement texts, sound cues and navigation requests as a reference model of the pre-refactor controller.

**Validates: Requirements 3.7, 4.4**

### Property 5: Press handling invariant

*For all* sequences of downs, ups, frames and interrupts (from the hub or the raw-key channel) with non-decreasing timestamps, `Switch_Presses` holds at most one press at a time, stops the sidetone exactly once for every start, and requests no frame while the switch is up and the screen wants no frames.

**Validates: Requirements 6.3, 6.4, 6.8, 6.11**

### Property 6: Emitter completeness and strictly increasing announcer ids

*For all* subscribe/emit interleavings, an `Emitter.emit` calls every listener captured at the start of that emit even when one of them unsubscribes during the emit; and *for all* sequences of announced texts, the `Announcer` ids strictly increase, so a repeated text is announced again.

**Validates: Requirements 7.1, 7.2, 7.3, 7.4**

### Property 7: Each keyer output maps to one lesson meaning

*For all* keyer outputs, `lessonEventFor` returns exactly one of a lesson event, `"alarm"`, or `null`, and never throws.

**Validates: Requirements 8.3, 8.7**

### Property 8: Learn list scan stays in bounds

*For all* sequences of next and choose gestures on the lesson list and the guide-end view, the `Learn_Navigator`'s highlighted index stays within the list.

**Validates: Requirements 8.8**

### Property 9: keyWithSession matches keyerReduce and stores the adaptive state

*For all* keyer states, keyer events and session timings, `keyWithSession` returns the same keyer state and outputs as calling `keyerReduce` with the session's configuration and adaptive state, and leaves the session holding exactly the adaptive state that `keyerReduce` returned.

**Validates: Requirements 10.1, 10.3**

### Property 10: Persisted store round trip

*For all* valid values of each `Persisted_Store` (settings, phrases, vocabulary, welcome choice, learn progress, offline note), writing the value and then reading it back through `Guarded_Storage` into a fresh store produces an equal in-memory value.

**Validates: Requirements 11.8, 11.9**

### Property 11: Newer-version data is never overwritten

*For all* `Newer_Version_Data` placed under any `Persisted_Store` key, opening the store leaves the stored text byte-for-byte unchanged and the store reports `"memory-only"` from `persistence()`. For the vocabulary store this is new behaviour, from `guardedStorage` (Decision 2).

**Validates: Requirements 11.3, 11.7, 11.10**

### Property 12: The vocabulary store follows its rules

*For all* sequences of vocabulary operations (learn from spoken text, clear learned words, add shorthand, remove shorthand), the view of the store built by `createVocabulary` equals `vocabularyCounts` of the state obtained by applying the `src/compose/vocabulary.ts` reducers directly to the same sequence. A fresh store opened over the same storage shows the same view. This catches a mis-wired rule in the injected `rules` object, the one new seam Decision 3 adds.

**Validates: Requirements 2.1, 11.2, 11.8**

## Error Handling

- **Blocked or failing storage.** Every `Persisted_Store` keeps its value in memory and reports `"memory-only"` from `persistence()` when `localStorage` is absent, a read throws, a write throws, or a newer version is seen (Requirement 11.7, 19.2). `createValueStore` centralises the try/catch so the three former hand-rolled stores share one path, each catch carrying a one-line "why it is safe" comment (Requirement 19.1).
- **Newer stored version.** `guardedStorage` returns `null` on read (freezing the store) and drops writes, so an older build never overwrites a newer file. The vocabulary Zustand store now persists through `guardedStorage` like settings and phrases, so it gets the same guard (Requirement 11.3).
- **Interrupt mid-press.** `Switch_Presses.onInterrupt` drops the press without classifying it, stops the sidetone and cancels any pending frame (Requirement 6.6); the Compose/Learn/Settings Connectors reset their keyer/view on the same signal, as today.
- **Malformed persisted data.** Each store's `parse` sanitises and never throws, falling back to the empty value (unchanged from today). For vocabulary, malformed JSON now reads as nothing stored inside `guardedStorage`, before Zustand's `createJSONStorage` sees it. The intended result is the same as today, an empty store. A new example test pins that result, and any existing vocabulary test touching malformed data keeps its Assertion.
- **No new error surfaces.** The refactor adds no new runtime failure modes; `suggestion-service`'s existing `fail()`/status path is untouched.

## Testing Strategy

### Dual approach

- **Property tests** (fast-check, ≥ 100 iterations each) cover the twelve universal properties above, next to their modules: `menu-nav.property.test.ts`, `switch-presses.property.test.ts`, `emitter.property.test.ts`, `keyer-to-lesson.property.test.ts`, `learn-nav.property.test.ts`, `session.property.test.ts` (for `keyWithSession`), store round-trip/newer-version properties beside each store (for vocabulary, in `src/app/vocabulary.property.test.ts`, next to the binding), and Property 12 in `src/app/vocabulary.property.test.ts`. A failing property keeps its shrunk counter-example as a regression test (tech.md).
- **Example tests** cover specific flows, integration points and edge cases: the kept compose/phrases/settings/learn controller tests, the layering test, and the knip run.

### Enforced structure (not PBT)

- **Layering** (`src/compose/layering.test.ts`, extended): controllers scanned for direct engine calls; every file in `src/state`, production or test, forbidden from importing `src/compose`; the existing `src/compose` and `src/compose/suggest` import rules left as they are; engine/input public export lists unchanged. This is the integration-level guard for findings 5, 6, 10, 12.
- **Knip** (`knip.json` + `npm run check`): a repository smoke check that fails on any unused file, export, exported type, duplicate export or dependency (Requirement 13.3, 13.4, 14.1, 14.2). `npm run format:check` also checks `knip.json`, including its comments.

### Vocabulary test moves (Decision 3)

- `src/state/vocabulary-store.test.ts` moves to `src/app/vocabulary.test.ts`, and the store-based cases of `src/state/vocabulary.property.test.ts` move to `src/app/vocabulary.property.test.ts`. Both build the store through `createVocabulary(storage)` and import `VOCABULARY_KEY` from `src/state`.
- The pure reducer, serialiser and sanitiser properties move to `src/compose/vocabulary.property.test.ts`, importing only `src/compose` and its suggest test helpers.
- UI tests switch from `createVocabularyStore(memoryStorage())` to `createTestVocabularyStore()` from Shared_Test_Helpers.
- Only import paths and the store-building call change. Every Assertion stays as it is.

### Test moves and splits (findings 8, 13; Requirement 20)

- Add `keyText(rig, "WTR")` built on the engine's `encode()`, and named `TAP_MS`, `HOLD_MS`, `LONG_HOLD_MS` equal to today's literals (Requirement 20.1–20.4); delete the Learn `MORSE` table and the compose `W/T/R/A/N/AR` code constants.
- Split the 988-line `compose-controller.test.ts` by area into `compose-controller-keying.test.ts`, `compose-controller-menu.test.ts`, `compose-controller-suggestions.test.ts`, `compose-controller-lifecycle.test.ts`, each under 400 lines (Requirement 20.7), with the shared rig in `src/ui/compose/test-helpers.ts`.
- Split the four-in-one "Clear learned words" test into four (20.5). Replace the `service.compute`/`playLetterCommitted` monkey-patch test with a check that the letter cue is in `sound.calls` when the suggestions announcement appears (20.6).
- Add Learn controller tests for each `Lesson_Event_Mapper` output kind and each `Learn_Navigator` effect (20.8, Requirement 8.6); add Settings controller tests for the switch check, the timing check and Reset everything (Requirement 9.8, 20.9).
- Move shared fakes to `src/ui/shared/test-helpers.ts`; rename the one test containing "as before" (18.6).

### Property test configuration

- Library: fast-check (already a devDependency). Minimum 100 iterations per property.
- Each property test carries the tag comment `Feature: code-health, Property N: <property text>` and references its design property.

## Migration order (every step leaves `npm run check` green)

Each numbered step is a self-contained change set; the full suite passes after each.

1. **Baseline** (Requirement 1). Record counts and line numbers in the `Build_Log` before any edit.
2. **Shared helpers, additive.** Add `src/ui/shared/emitter.ts`, `src/ui/shared/wall-clock.ts`, extend `switch-presses.ts` (raw-key channel + Decision 1 cancel-on-up) with new property tests; nothing consumes them yet. Existing `switch-presses` users (Learn, scan-screen) keep passing because cancel-on-up only tightens idle behaviour.
3. **keyWithSession.** Add it to `session.ts` with its model-based property; leave callers unchanged.
4. **Compose split.** Add `menu-nav.ts`, `suggestion-tracker.ts`, `compose-actions.ts` (with tests), then rewrite `compose-controller.ts` as a Connector using them, `keyWithSession`, `Switch_Presses`, `Emitter`, `Announcer`; remove the side channels. Split the compose test file. Keep every assertion.
5. **Learn.** Add `learn-nav.ts`, `keyer-to-lesson.ts`, `withGuidance`; rewrite `learn-controller.ts` as a Connector; add the new Learn tests.
6. **Settings.** Add `settings-checks.ts`, `timing-guard.ts`; move Settings onto `Switch_Presses` with the raw-key channel; add the new Settings tests.
7. **Phrases.** Move `phrases-controller.ts` onto `Switch_Presses`, `Emitter`, `Announcer`; rename `ctx` → `context` in `phrases-nav.ts`.
8. **Layering test extension.** Extend `layering.test.ts` for controllers and for `state → compose`. (Run after step 9 so it is green.)
9. **Storage unification.** Add `createValueStore`; rewrite welcome/learn-progress/offline stores on it. Move the vocabulary model (types, reducers, serialiser, sanitiser) to `src/compose/vocabulary.ts` and add `createVocabularyRules` and `vocabularyCounts`. Change `src/state/vocabulary-store.ts` to take `rules`, persist through `guardedStorage` and report `persistence()`, keeping Zustand `persist`. Add `src/app/vocabulary.ts` and call it from `src/app/services.ts`. Add `createTestVocabularyStore` to Shared_Test_Helpers and switch the UI tests to it. Move the vocabulary tests as listed under "Vocabulary test moves". Delete `safeStorage` and the duplicate `resolveStorage` copies; update `src/state/index.ts`, `src/compose/index.ts` and importers. Now the extended layering test passes.
10. **Shared types and fakes.** Replace `Announcement` with `LiveAnnouncement`, move `WallClock`, dedupe `Press`, hoist shared fakes, make navigator type names distinct.
11. **Dead code and config.** Delete unused index files and the two deep-vs-barrel mismatch; drop `export` from same-file-only names; trim barrels; delete unused test helpers; remove the path aliases. Add `knip` as an exact-pinned devDependency (`6.51.0`) and `knip.json` (with a `//` reason above any ignore); confirm `npm run format:check` passes on it; add `knip` to `npm run check`.
12. **Names, comments, catch blocks.** Apply the remaining renames (`cur`, `cb`, `v`, `audio`), rewrite the alarm/settings headers, remove "as before" and spec numbers, add catch-block reasons.
13. **File-size reasons.** Add the one-line header reason to each kept `Long_File`.
14. **Resolution, docs, verification.** Append the `Resolution_Section` to the review; update the README and `Build_Log` (including the `Frame_Cancel_Decision`, the `knip` step in `npm run check`, and the README's "Learned words" line, which today points at `src/state/vocabulary*.ts` and must name `src/compose/vocabulary.ts` and `src/state/vocabulary-store.ts`); run `npm run check` and `npm run test:e2e`; write the `Closing_Summary`.
