# Implementation Plan: Compose Screen

## Overview

The plan builds the Compose screen from the inside out, following the layering in `structure.md`: the pure Composer first, then the Speaker and Sound_Service, then the settings store, then the pure UI helpers, then the Compose_Controller, then the React components, then the App wiring, then the end-to-end tests and documentation. Each step ends wired into the previous one, so no code is left unused.

The implementation language is TypeScript (strict), as in the design. `src/engine` and `src/input` are used as they are and must not change.

Rules that apply to every task:

- Every test task is required. Do not skip property tests, component tests or e2e tests. Do not weaken or delete an existing test or property (Requirement 21.11). A failing property is kept as a regression test with its shrunk counter-example and the code is fixed (Requirement 22.3).
- Each property test carries the tag comment `// Feature: compose-screen, Property N: <property text>` and runs with `{ numRuns: 100 }` or more.
- When a task is finished, mark it done in this file and append one line to `docs/build-log.md` with the date, what changed and anything surprising, including any counter-example (Requirements 22.1, 22.2). The "Build log" sub-tasks below cover the rows for the preceding group so the rows are written in one pass.
- Do not create a git commit (Requirement 22.4).
- The only new package is the dev dependency `@testing-library/react` (design.md names Testing Library conventions for component tests). Justification: renders React components in jsdom for the component tests; dev only, MIT licence, no runtime effect.
- No runtime network access, no `Date.now()`, `performance.now()` or `setTimeout` in engine-facing or controller code (Requirements 9.7, 20.7).

## Tasks

- [x] 1. Set up dependencies and shared types
  - [x] 1.1 Add the component-test dependency
    - Add `@testing-library/react` as a dev dependency with `npm install --save-dev` and confirm `npm run test` still runs under the jsdom setup in `vitest.config.ts`
    - Check its licence is MIT and note the dev dependency in the README commands or testing section only if the README lists dev tooling
    - _Requirements: 21.2, 21.3, 20.6_

  - [x] 1.2 Define shared types for compose, speech and state
    - In `src/compose/types.ts`: `TapeEntry`, `LogEntry`, `ComposerState`, `ComposerInput` (including the `menu-command` variant), `ComposerEvent`, `ComposerResult`
    - In `src/speech/types.ts`: `SoundMode` (`tone` | `sounder` | `off`), plus the `Speaker`, `SpeechSynthesisLike`, `SoundService` and `AudioContextLike` interfaces from the design
    - In `src/state/types.ts`: `KeyingMode`, `ComposeSettings`, `ComposeSettingsStore`
    - Use the engine's own `KeyerOutput`, `CommandCode` and `Element` types; extend the existing files without removing exports
    - _Requirements: 1.1, 4.2, 7.1, 8.8, 11.1, 11.6, 20.1, 20.2, 20.3_

- [x] 2. Implement the Composer reducer
  - [x] 2.1 Implement `composerReduce`, `initialComposerState` and `sentenceCase`
    - Create `src/compose/composer.ts` with an exhaustive `switch` over every `ComposerInput` variant and no `default` catch-all, following the dispatch table in design.md
    - Keep the module pure: imports only from `src/engine` and `src/compose`, no React, no clock; use the timestamp on the input
    - Enforce no leading space and no double space after every change; re-apply `sentenceCase` after every message change
    - Export from `src/compose/index.ts`
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 2.1, 2.2, 2.3, 2.4, 3.1, 3.2, 3.3, 3.5, 4.1, 4.2, 4.3, 4.4, 4.5, 5.1, 5.3, 5.4, 6.1, 20.1_

  - [x] 2.2 Write unit tests for the Composer
    - `src/compose/composer.test.ts`: exact initial state, "Hi" built from characters, space at start and double space ignored, delete-word on trailing spaces, speak with and without text, clear keeps the log, alarm event, rejected tape entry, long-hold no-op
    - _Requirements: 1.1, 2.2, 2.3, 3.2, 4.3, 4.5, 5.1, 5.3, 5.4_

  - [x] 2.3 Write property test for elements and the Message
    - `src/compose/composer-entry.property.test.ts`
    - **Property 1: Elements never touch the Message**
    - **Validates: Requirements 1.7**

  - [x] 2.4 Write property test for character commit
    - Same file as 2.3
    - **Property 2: Character commit appends and re-cases**
    - **Validates: Requirements 1.2, 1.4, 1.5, 1.6, 1.8**

  - [x] 2.5 Write property test for the Sentence_Case invariant
    - `src/compose/composer-invariants.property.test.ts`, with an arbitrary over all `ComposerInput` variants
    - **Property 3: Sentence case is a standing invariant**
    - **Validates: Requirements 1.3, 6.4**

  - [x] 2.6 Write property test for spacing
    - Same file as 2.5
    - **Property 4: No leading or doubled space**
    - **Validates: Requirements 2.1, 2.2, 2.3, 2.4, 6.3**

  - [x] 2.7 Write property test for totality
    - Same file as 2.5, including adversarial orderings (speak on empty, repeated delete-word on empty, rejected right after alarm)
    - **Property 13: The Composer never throws and always returns a valid state**
    - **Validates: Requirements 6.2**

  - [x] 2.8 Write property test for delete undoing append
    - `src/compose/composer-delete.property.test.ts`
    - **Property 5: Delete undoes append**
    - **Validates: Requirements 3.1, 3.3, 3.4, 6.5**

  - [x] 2.9 Write property test for delete-word
    - Same file as 2.8
    - **Property 6: Delete word removes the trailing word and its spaces**
    - **Validates: Requirements 3.2, 3.5**

  - [x] 2.10 Write property test for speaking a non-empty Message
    - `src/compose/composer-speak.property.test.ts`
    - **Property 7: Speaking a non-empty message moves it to the log**
    - **Validates: Requirements 4.1, 4.2, 6.6**

  - [x] 2.11 Write property test for speaking an empty Message
    - Same file as 2.10
    - **Property 8: Speaking an empty message changes nothing**
    - **Validates: Requirements 4.3, 6.7**

  - [x] 2.12 Write property test for log ordering
    - Same file as 2.10
    - **Property 9: The log only ever grows by appending, in request order**
    - **Validates: Requirements 4.4, 6.8**

  - [x] 2.13 Write property test for clear
    - Same file as 2.10
    - **Property 10: Clear empties the message without touching the log**
    - **Validates: Requirements 4.5**

  - [x] 2.14 Write property test for alarm and long-hold
    - `src/compose/composer-events.property.test.ts`
    - **Property 11: Alarm and long-hold never change the message**
    - **Validates: Requirements 5.1, 5.4**

  - [x] 2.15 Write property test for rejected sequences
    - Same file as 2.14
    - **Property 12: Rejected sequences are recorded, never applied**
    - **Validates: Requirements 5.3**

  - [x] 2.16 Build log: Composer
    - Mark tasks 2.1 to 2.15 done in this file and append one row each (or one grouped row per file) to `docs/build-log.md`, recording any counter-example
    - _Requirements: 22.1, 22.2_

- [x] 3. Implement the Speaker and the Sound_Service
  - [x] 3.1 Implement `chunkForSpeech`
    - `src/speech/chunk.ts`: pure; split at sentence boundaries first, then word boundaries; never mid-word; default `maxLength` 160
    - _Requirements: 7.3_

  - [x] 3.2 Write property test for speech chunking
    - `src/speech/chunk.property.test.ts`
    - **Property 14: Speech chunking never exceeds the limit and preserves words**
    - **Validates: Requirements 7.3**

  - [x] 3.3 Implement the Speaker and the fake Speaker
    - `src/speech/speaker.ts`: `createSpeaker(synth | null)` that calls `cancel()` before queuing, speaks chunks in order, listens for `voiceschanged`, picks the stored voice when present, reports `isAvailable()` false when `synth` is null or `voices` is empty; `createFakeSpeaker()` that records every text
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.8_

  - [x] 3.4 Write unit tests for the Speaker
    - `src/speech/speaker.test.ts`: `cancel()` before every `speak()`, long text split into utterances of 160 characters or fewer in order, `voiceschanged` updates `voices`, stored voice used, null synth and empty voices give `isAvailable()` false, fake speaker records text
    - _Requirements: 7.2, 7.3, 7.4, 7.5, 7.6, 7.8_

  - [x] 3.5 Implement the Sound_Service
    - `src/speech/sound-service.ts`: `createSoundService(factory)`; create or resume the context on the first press; 620 Hz sine sidetone with 5 ms attack and release in `tone` mode; click on down and clack on up in `sounder` mode; four distinct cues; silent in `off` mode; every method a no-op when the factory returns null or throws
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.7, 8.8_

  - [x] 3.6 Write unit tests for the Sound_Service
    - `src/speech/sound-service.test.ts` with a fake `AudioContextLike`: resume when suspended, 620 Hz and envelope times, sounder click versus clack, off mode silent, four cues differ in pitch pattern, null factory does not throw
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.7_

  - [x] 3.7 Export the speech public API
    - Update `src/speech/index.ts` to export the types, `createSpeaker`, `createFakeSpeaker`, `chunkForSpeech`, `createSoundService` with named exports only
    - _Requirements: 20.2, 20.6_

  - [x] 3.8 Build log: speech
    - Mark tasks 3.1 to 3.7 done and append rows to `docs/build-log.md`
    - _Requirements: 22.1, 22.2_

- [x] 4. Implement the Compose_Settings_Store
  - [x] 4.1 Implement `sanitiseSettings` and the persisted store
    - `src/state/settings-store.ts`: `createComposeSettingsStore()` on Zustand `create` with `persist`, key `sounder:v1:compose-settings`, `version: 1`, a `migrate` function, and `merge` that calls `sanitiseSettings`; defaults `tone`, `null`, 1.0, `one-switch`; `textScale` clamped to 0.5 to 2.0; also a `useComposeSettingsStore` hook export; no import from `src/ui`
    - Export from `src/state/index.ts`
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.6, 20.3_

  - [x] 4.2 Write property test for settings sanitising
    - `src/state/settings-store.property.test.ts` using arbitrary JSON values
    - **Property 15: Malformed settings always sanitise to valid defaults**
    - **Validates: Requirements 11.1, 11.4**

  - [x] 4.3 Write unit tests for the settings store
    - `src/state/settings-store.test.ts`: defaults, values persist under a key starting `sounder:v1:`, stored version and migration of an older shape, corrupted JSON falls back per field, store module has no `src/ui` import
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.6_

  - [x] 4.4 Build log: settings store
    - Mark tasks 4.1 to 4.3 done and append rows to `docs/build-log.md`
    - _Requirements: 22.1, 22.2_

- [x] 5. Checkpoint - Composer, speech and settings
  - Ensure all tests pass, ask the user if questions arise.

- [x] 6. Implement the pure UI helpers
  - [x] 6.1 Implement `holdMeterZone`
    - `src/ui/compose/hold-meter.ts`: returns `{ zone, fraction }` from elapsed milliseconds and `EffectiveTiming`, using `classifyPress` boundaries; fraction non-decreasing and within 0 to 1
    - _Requirements: 14.1, 14.3, 14.4_

  - [x] 6.2 Write property test for hold meter zones
    - `src/ui/compose/hold-meter.property.test.ts`
    - **Property 16: Hold meter zones agree with the classifier**
    - **Validates: Requirements 14.1, 14.3, 14.4**

  - [x] 6.3 Implement `visibleTapeEntries`
    - `src/ui/compose/tape-window.ts`: keeps entries within 8000 ms of and not after `now`, in original order
    - _Requirements: 15.4_

  - [x] 6.4 Write property test for the tape window
    - `src/ui/compose/tape-window.property.test.ts`
    - **Property 17: The tape window keeps exactly what is recent**
    - **Validates: Requirements 15.4**

  - [x] 6.5 Implement the Morse tree path functions
    - `src/ui/compose/tree-paths.ts`: `treeNodes`, `litPath`, `isPrefixOfAnyCode`, built from the engine codec at module load with no second copy of the table
    - _Requirements: 16.2, 16.3, 16.4, 16.5, 16.6, 16.7_

  - [x] 6.6 Write property test for tree paths
    - `src/ui/compose/tree-paths.property.test.ts`, over every code in the engine table
    - **Property 18: The lit tree path matches the codec table for every code**
    - **Validates: Requirements 16.4, 16.6, 16.7**

  - [x] 6.7 Implement the Menu_Item_Registry
    - `src/ui/compose/menu-registry.ts`: `MenuItem`, `buildMenuItems` (stable sort by `order`), `coreMenuItems` (Space, Delete, Speak, Clear message with a confirm step, Close), `commandHint` codes for Space, Delete and Speak
    - _Requirements: 18.2, 18.3, 18.4, 18.7_

  - [x] 6.8 Write property test for the registry
    - `src/ui/compose/menu-registry.property.test.ts`
    - **Property 19: The Action_Menu list matches the registry, ordered and extensible**
    - **Validates: Requirements 18.3, 18.4**

  - [x] 6.9 Write unit tests for the core menu items
    - `src/ui/compose/menu-registry.test.ts`: the five items in fixed order, Clear message has a confirm step, a later item is inserted at its order position
    - _Requirements: 18.2, 18.3, 18.4, 18.10_

  - [x] 6.10 Build log: UI helpers
    - Mark tasks 6.1 to 6.9 done and append rows to `docs/build-log.md`
    - _Requirements: 22.1, 22.2_

- [x] 7. Implement the Compose_Controller
  - [x] 7.1 Implement `useComposeController`
    - `src/ui/compose/useComposeController.ts` with injected `hub`, `clock`, `scheduler`, `speaker`, `sound`, `settings`, `menuRegistry`
    - Start the hub on mount and stop it in the effect cleanup; hold one `TimingConfig` and one adaptive state per source from `defaultTimingConfig(source)`; store the adaptive state returned by `keyerReduce`
    - Menu closed: send events to `keyerReduce` and fold outputs into `composerReduce`; `long-hold` opens the menu and discards the pending sequence; `command` outputs routed to the Composer; `character` sets the announcement; `spoken` calls `speaker.speak`; `alarm-requested` re-exposed through a small emitter
    - Menu open: `classifyPress` with the source's `effectiveTiming`, then `next`, `choose` or `back` to `scanReduce`; ignored presses change nothing; opening and closing ignore the matching long-hold `up`; closing resets to `initialKeyerState()`
    - Run sound and visual feedback first within the same frame; one pending animation frame, scheduled only while a sequence or armed word space exists; never call `Date.now()`, `performance.now()` or `setTimeout`
    - First press of the session resumes audio; `two-switch` setting configures the Keyer with the `dot` switch id
    - Chosen items without a confirm step run, close the menu and play the item-chosen cue; Clear message opens the Confirmation_Step with Cancel highlighted first; a long hold in the step returns to the main list
    - Discard the press that opened Compose from Welcome and ignore its matching `up`
    - _Requirements: 4.1, 5.1, 5.2, 8.1, 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 9.8, 9.9, 9.10, 9.11, 9.12, 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 10.8, 11.5, 12.2, 12.3, 18.1, 18.8, 18.9, 18.10, 18.11, 18.12, 18.13, 19.8_

  - [x] 7.2 Write controller tests
    - `src/ui/compose/useComposeController.test.tsx` with fake hub, clock, scheduler, speaker and sound: ticks scheduled only while a sequence or armed word space is pending and never while idle; at most one pending frame; menu open and close ignore the long-hold `up`; dot, dash, long hold and ignored presses in the menu; `spoken` reaches the fake speaker; `alarm-requested` reaches a subscriber; two-switch mode wiring; first press discarded; hub stopped on unmount; adaptive state stored per source
    - _Requirements: 5.2, 9.1, 9.2, 9.4, 9.5, 9.6, 9.7, 9.12, 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 11.5, 12.2, 12.3, 21.4_

  - [x] 7.3 Build log: controller
    - Mark tasks 7.1 and 7.2 done and append rows to `docs/build-log.md`
    - _Requirements: 22.1, 22.2_

- [x] 8. Build the Compose_Screen components
  - [x] 8.1 Add the design tokens the screen needs
    - In `src/ui/theme.css`, declare any missing tokens (`--ink`, `--paper`, `--brass`, `--signal`, and any tape, tree and menu tokens) once; no literal colour values in components; verify `--paper` on `--ink` is at least 7:1
    - _Requirements: 17.3, 17.9_

  - [x] 8.2 Implement `BrassKey`
    - `src/ui/compose/BrassKey.tsx`: spreads `switchTargetProps()`, depressed and raised states within one frame, text label naming its purpose, Active_Source label, at least one third of viewport height at 360 by 640, and at least 200 px high and 50 percent of width above 768 px
    - _Requirements: 13.1, 13.2, 13.3, 13.4, 13.5, 13.6, 13.7_

  - [x] 8.3 Write component tests for `BrassKey`
    - `src/ui/compose/BrassKey.test.tsx`: pressed and raised states, target attributes, text labels, source label
    - _Requirements: 13.2, 13.3, 13.4, 13.5, 13.7_

  - [x] 8.4 Implement `HoldMeter` and `LetterPauseRing`
    - `src/ui/compose/HoldMeter.tsx` and `LetterPauseRing.tsx`: three labelled zones with boundaries from the Effective_Timing, current zone name as text, ring drains over the letter pause from the last `up`, hidden after commit, discrete steps under Reduced_Motion
    - _Requirements: 14.1, 14.2, 14.3, 14.4, 14.5, 14.6, 14.7, 14.8, 19.4_

  - [x] 8.5 Write component tests for `HoldMeter` and `LetterPauseRing`
    - `src/ui/compose/HoldMeter.test.tsx`: zone labels, boundaries move when timing changes, zone name text, ring visible and hidden, reduced-motion stepping
    - _Requirements: 14.2, 14.4, 14.5, 14.7, 14.8_

  - [x] 8.6 Implement `Tape`
    - `src/ui/compose/Tape.tsx`: round dot and bar, upper-case letter beneath its elements, struck-through rejected sequences, entries from `visibleTapeEntries`, transition under 150 ms or none under Reduced_Motion, text equivalents with a polite Live_Region for letters and rejected sequences
    - _Requirements: 15.1, 15.2, 15.3, 15.4, 15.5, 15.6, 15.7_

  - [x] 8.7 Write component tests for `Tape`
    - `src/ui/compose/Tape.test.tsx`: dot and bar, letter, rejected strike-through, 8-second window, glide versus step, live-region text
    - _Requirements: 15.1, 15.2, 15.3, 15.5, 15.6, 15.7_

  - [x] 8.8 Implement `MorseTree`
    - `src/ui/compose/MorseTree.tsx`: SVG with root at top, dot left, dash right; first four levels labelled; lit path thicker and in `--signal`; two next nodes emphasised; next level shown for the current branch past four elements; unmatched path marked by shape or pattern as well as colour; node labels at least 12 px rendered at 360 px; accessible name and text description of the path and next letters
    - _Requirements: 16.1, 16.2, 16.3, 16.4, 16.5, 16.7, 16.8, 16.9, 16.10_

  - [x] 8.9 Write component tests for `MorseTree`
    - `src/ui/compose/MorseTree.test.tsx`: for every code in the engine code table, render the tree with that sequence and check the lit nodes equal the path; plus SVG structure, accessible name, unmatched marking and deeper levels
    - _Requirements: 16.1, 16.2, 16.3, 16.5, 16.6, 16.7, 16.9, 21.2_

  - [x] 8.10 Implement `ActionMenu`
    - `src/ui/compose/ActionMenu.tsx`: list from `buildMenuItems`, one highlighted item with a 4 px `--brass` border, scale-up and pointer mark, labels at least 28 px, command hints as dot and bar shapes with text, wrap-around, Confirmation_Step with Clear and Cancel, no timer, polite Live_Region announcing the highlighted label, no special-casing of items by id
    - _Requirements: 18.1, 18.2, 18.3, 18.4, 18.5, 18.6, 18.7, 18.8, 18.9, 18.10, 18.11, 18.12, 18.13, 18.14, 18.15, 19.3, 19.7_

  - [x] 8.11 Write component tests for `ActionMenu`
    - `src/ui/compose/ActionMenu.test.tsx`: order, wrap-around, single highlight, Confirmation_Step with Cancel first, Cancel and long hold return without clearing, registry extension needs no component change, live-region announcement
    - _Requirements: 18.2, 18.3, 18.4, 18.5, 18.8, 18.10, 18.11, 18.14, 21.3_

  - [x] 8.12 Implement the message, log, suggestion strip and announcements
    - `src/ui/compose/MessageLine.tsx`, `ConversationLog.tsx`, `SuggestionStrip.tsx`, `Announcer.tsx`: Message at 28 px or more on phones and 40 px or more on desktop scaled by text size; prompt "Tap the key for E" while empty; log without truncation, newest entries kept; explanatory line while the log is empty; empty reserved suggestion region; polite Live_Regions for letters, spoken messages, menu changes and cues; "Nothing to say" kept visible until the next press; persistent speech-unavailable line with the spoken message in large type
    - _Requirements: 7.7, 8.6, 17.3, 17.4, 17.5, 17.6, 17.7, 17.8, 17.11, 19.1, 19.2, 19.3, 19.8_

  - [x] 8.13 Implement `ComposeScreen`
    - `src/ui/compose/ComposeScreen.tsx`: layout from top to bottom of log, message, tree, tape, suggestion strip and Brass_Key with no scrolling at 360 by 640; tree and log side by side above 768 px; hold meter and ring placed beside the key; semantic HTML; no decorative Halloween imagery; no animation changing more than three times a second; no pulsing, glow or glide under Reduced_Motion; export from `src/ui/compose/index.ts`
    - _Requirements: 17.1, 17.2, 17.9, 17.10, 19.4, 19.5, 19.7, 20.4_

  - [x] 8.14 Write component tests for `ComposeScreen`
    - `src/ui/compose/ComposeScreen.test.tsx`: region order, prompt and empty-log copy, speech-unavailable line, "Nothing to say" persistence, reduced-motion class, no literal colours in component sources
    - _Requirements: 7.7, 17.1, 17.6, 17.7, 17.9, 17.11, 19.4, 19.8_

  - [x] 8.15 Build log: components
    - Mark tasks 8.1 to 8.14 done and append rows to `docs/build-log.md`
    - _Requirements: 22.1, 22.2_

- [x] 9. Wire the App shell
  - [x] 9.1 Wire Welcome to Compose in the App
    - Update `src/app/App.tsx` to keep the single `screen` value, build the hub, Speaker, Sound_Service and settings store, move to Compose on the first press of any source and discard that press, and stop the hub when leaving Compose; no URL router
    - _Requirements: 9.1, 12.1, 12.2, 12.3, 12.4_

  - [x] 9.2 Write tests for the Welcome to Compose transition
    - `src/app/App.test.tsx`: first press from each source shows Compose, that press does not reach the Keyer, the matching `up` is ignored, `screen` is a single value
    - _Requirements: 12.1, 12.2, 12.3, 12.4_

  - [x] 9.3 Write layering and source-scan tests
    - `src/compose/layering.test.ts`: scan source text (as `browser-environment.test.ts` does, with `import.meta.glob` and `?raw`) to check `src/compose` imports only `src/engine` and `src/compose` and has no React import, `src/state` has no `src/ui` import, `src/ui/compose` calls no `decode` or timing function directly, nothing in `src/` uses `Date.now`, `performance.now` or `setTimeout` in controller or engine-facing code, no network API is used, and `src/engine` and `src/input` public exports are unchanged
    - _Requirements: 6.1, 9.7, 11.6, 20.1, 20.2, 20.3, 20.4, 20.5, 20.6, 20.7_

  - [x] 9.4 Build log: App wiring
    - Mark tasks 9.1 to 9.3 done and append rows to `docs/build-log.md`
    - _Requirements: 22.1, 22.2_

- [x] 10. Checkpoint - unit, property and component tests
  - Ensure all tests pass, ask the user if questions arise.

- [x] 11. Write the end-to-end tests
  - [x] 11.1 Add e2e helpers
    - `tests/e2e/helpers/switch.ts` and `tests/e2e/helpers/fake-speech.ts`: a fake clock (Playwright's `page.clock`), Space `keydown` and `keyup` only, a `keyMorse(page, "HI")` helper using ideal timing for dot, dash, letter pause and word pause, and an init script that installs a fake `speechSynthesis` recording spoken text and exposing it to the test
    - _Requirements: 21.5_

  - [x] 11.2 Write the keying e2e test
    - `tests/e2e/compose-keying.spec.ts`: from Welcome, press Space to reach Compose, key "HI", wait for the letters, expect the Message "Hi"
    - _Requirements: 12.1, 21.5, 21.6_

  - [x] 11.3 Write the speak e2e test
    - `tests/e2e/compose-speak.spec.ts`: key "HI", long hold to open the menu, scan to Speak, hold to choose it, expect "Hi" in the Conversation_Log and in the fake `speechSynthesis`
    - _Requirements: 4.1, 9.12, 21.5, 21.7_

  - [x] 11.4 Write the delete e2e test
    - `tests/e2e/compose-delete.spec.ts`: key a letter followed by the delete code `.-.-` and expect the Message as it was before the letter
    - _Requirements: 3.1, 21.5, 21.8_

  - [x] 11.5 Write the menu-scan e2e test
    - `tests/e2e/compose-menu.spec.ts`: long hold opens the menu, taps move the highlight and wrap, long hold closes it; the Clear message flow with Cancel first and a confirmed clear; no timer closes the menu
    - _Requirements: 10.2, 10.4, 18.1, 18.8, 18.10, 18.11, 18.12, 18.13, 21.5, 21.9_

  - [x] 11.6 Write the accessibility e2e test
    - `tests/e2e/compose-a11y.spec.ts`: `@axe-core/playwright` scan of the Compose_Screen with the menu closed and with it open, expecting no violations; check at a 360 by 640 viewport that the page does not scroll
    - _Requirements: 17.1, 19.6, 21.10_

  - [x] 11.7 Build log: end-to-end tests
    - Mark tasks 11.1 to 11.6 done and append rows to `docs/build-log.md`
    - _Requirements: 22.1, 22.2_

- [x] 12. Update documentation
  - [x] 12.1 Update the README
    - In `README.md`, describe the Compose screen and the one-switch path for it; update the project structure listing for the new `compose/`, `speech/`, `state/` and `ui/compose/` contents; list the new test files and the `npm run test:e2e` flows; add a short note on how Kiro was used for this spec; check `NOTICE.md` needs no new entry (no new data or fonts)
    - _Requirements: 20.6, 21.12_

  - [x] 12.2 Build log: documentation and wrap-up
    - Mark tasks 12.1 and 12.2 done and append the final rows to `docs/build-log.md`, including a short summary of any counter-examples found across the spec
    - _Requirements: 22.1, 22.2_

- [x] 13. Final checkpoint - full check and end-to-end run
  - Run `npm run check` and `npm run test:e2e` and confirm both pass; confirm no existing test or property was weakened or deleted
  - Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 21.11, 21.12_

- [x] 14. Follow-up: pronoun I
  - Source: hands-on review, Part A item 3. A lone "i" mid-sentence was shown as "i". The pronoun I and I'm, I'll, I've and I'd are now always capitalised (Requirements 1.9 to 1.11, 6.9 to 6.11; design "Sentence_Case and Pronoun_I", Properties 20 and 21).
  - Every sub-task below appends one row to `docs/build-log.md` when it is done, with the date, what changed and any counter-example, and marks itself done in this file (Requirements 22.1, 22.2). No git commit (Requirement 22.4). Do not weaken or delete any existing test or property (Requirement 21.11).

  - [x] 14.1 Add the Pronoun_I rule to `sentenceCase`
    - In `src/compose/composer.ts`, extend `sentenceCase` so that, after the sentence-start rule, an "i" at the start of the message or after a character that is not a letter or digit is upper case when the characters after it up to the next Word_Boundary (end of message, or any character that is not a letter, digit or apostrophe) are one of `""`, `"'"`, `"'m"`, `"'l"`, `"'ll"`, `"'v"`, `"'ve"`, `"'d"`; compare characters in lower case so the output depends only on `message.toLowerCase()`
    - A trailing lone "i" is capitalised; appending a letter or digit re-cases it to lower case through the existing re-application of `sentenceCase`
    - Update the module header comment, the `sentenceCase` doc comment and the `acceptText` doc comment ("decides each character only from what comes before it" becomes "never looks past the end of the current word"); keep `sentenceCase` pure, total and free of new imports
    - Append a build-log row
    - _Requirements: 1.3, 1.9, 1.10, 1.11, 6.10, 6.11_

  - [x] 14.2 Add the Pronoun_I rule to `oracleSentenceCase`
    - In `src/compose/test-helpers.ts`, keep the existing segment split, then upper-case every Pronoun_I with the regular expression given in design.md under Property 3, so the oracle stays independent of the implementation's character loop; update its doc comment
    - Run `src/compose/composer-invariants.property.test.ts` (Property 3) and confirm it passes against the updated implementation
    - Append a build-log row
    - _Requirements: 1.3, 1.9, 6.4_

  - [x] 14.3 Write property test for the pronoun I
    - New file `src/compose/sentence-case.property.test.ts`, tag `// Feature: compose-screen, Property 20: The pronoun I is always capitalised`, `{ numRuns: 100 }` or more
    - Generate messages from words including "i", "i'm", "i'll", "i've", "i'd", "i'", "i'l", "i'v" and look-alikes "it", "is", "hi", "ill", "pi", "i2", "i'x", in random case, joined by single spaces, with optional ".", ",", "?" or "!" after a word; check every Pronoun_I is "I", every other "i" not at a sentence start is "i", and appending a letter or digit after a trailing lone "i" lower-cases it unless it starts the message or a sentence
    - **Property 20: The pronoun I is always capitalised**
    - **Validates: Requirements 1.9, 1.10, 1.11, 6.9**
    - Append a build-log row

  - [x] 14.4 Write property test for idempotence and prefix stability
    - Same file as 14.3, tag `// Feature: compose-screen, Property 21: Sentence case is idempotent, case-blind and stable on completed words`
    - Over arbitrary strings built from `SUPPORTED_CHARS`, spaces and both cases: `sentenceCase(sentenceCase(m)) === sentenceCase(m)`, `sentenceCase(m) === sentenceCase(m.toLowerCase())`, `sentenceCase(m).toLowerCase() === m.toLowerCase()`; for `p` empty or ending in a Word_Boundary character and any `s`, `sentenceCase(p + s).startsWith(sentenceCase(p))`
    - **Property 21: Sentence case is idempotent, case-blind and stable on completed words**
    - **Validates: Requirements 6.10, 6.11**
    - Append a build-log row

  - [x] 14.5 Write example tests for the pronoun I
    - In `src/compose/composer.test.ts`, add a `describe("pronoun I")` block with `sentenceCase` examples: "i am" → "I am", "yes i'm here" → "Yes I'm here", "it" → "It", "hi" → "Hi", "this is it" → "This is it", "ok i'll go" → "Ok I'll go", "i've", "i'd", "who? i!" → "Who? I!", "ill" and "pi" stay lower case, "ok i'x" → "Ok i'x"
    - Through `composerReduce` with `character` inputs: keying "OK I" gives "Ok I", then "T" gives "Ok it", then `cmd:delete-char` gives "Ok I" again; accepting the suggestion "i" after "ok " gives "Ok I "
    - Keep every existing test in the file unchanged
    - Append a build-log row
    - _Requirements: 1.9, 1.10, 1.11, 3.4_

  - [x] 14.6 Confirm the suggestions-and-shorthand properties still hold
    - Run `src/compose/composer-accept.property.test.ts` (suggestions-and-shorthand Properties 1 to 3, which rely on `head` being unchanged and on `sentenceCase(m) + " " === sentenceCase(m + " ")`), `src/compose/suggest/suggest.property.test.ts`, `src/compose/suggest/expander.property.test.ts`, `src/compose/composer-entry.property.test.ts` and `src/compose/composer-delete.property.test.ts`
    - If any fails, keep the shrunk counter-example as a regression test next to the failing property and fix `sentenceCase`, not the test (Requirement 22.3)
    - Append a build-log row, recording any counter-example
    - _Requirements: 3.4, 6.5, 6.11, 21.11, 22.3_

- [x] 15. Checkpoint - pronoun I follow-up
  - Run `npm run check` and confirm it passes with no existing test or property weakened or deleted; append a build-log row
  - Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 21.11, 21.12_

## Notes

- Every test sub-task in this plan is required because the user wants all tasks implemented; nothing is marked optional.
- Each task references specific requirements for traceability.
- Property tests validate the 21 correctness properties in design.md; unit and component tests cover the concrete examples.
- The `src/engine` and `src/input` modules must not change (Requirement 20.5).
- Do not create git commits (Requirement 22.4).

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2"] },
    { "id": 2, "tasks": ["2.1", "3.1", "3.5", "4.1"] },
    { "id": 3, "tasks": ["2.2", "2.3", "2.5", "2.8", "2.10", "2.14", "3.2", "3.3", "3.6", "4.2", "4.3"] },
    { "id": 4, "tasks": ["2.4", "2.6", "2.9", "2.11", "2.15", "3.4", "3.7"] },
    { "id": 5, "tasks": ["2.7", "2.12", "3.8"] },
    { "id": 6, "tasks": ["2.13", "4.4"] },
    { "id": 7, "tasks": ["2.16"] },
    { "id": 8, "tasks": ["5"] },
    { "id": 9, "tasks": ["6.1", "6.3", "6.5", "6.7", "8.1"] },
    { "id": 10, "tasks": ["6.2", "6.4", "6.6", "6.8", "6.9", "7.1"] },
    { "id": 11, "tasks": ["6.10", "7.2", "8.2", "8.4", "8.6", "8.8", "8.10", "8.12"] },
    { "id": 12, "tasks": ["7.3", "8.3", "8.5", "8.7", "8.9", "8.11", "8.13"] },
    { "id": 13, "tasks": ["8.14", "9.1"] },
    { "id": 14, "tasks": ["8.15", "9.2", "9.3"] },
    { "id": 15, "tasks": ["9.4"] },
    { "id": 16, "tasks": ["10"] },
    { "id": 17, "tasks": ["11.1"] },
    { "id": 18, "tasks": ["11.2", "11.3", "11.4", "11.5", "11.6", "12.1"] },
    { "id": 19, "tasks": ["11.7"] },
    { "id": 20, "tasks": ["12.2"] },
    { "id": 21, "tasks": ["13"] },
    { "id": 22, "tasks": ["14.1"] },
    { "id": 23, "tasks": ["14.2"] },
    { "id": 24, "tasks": ["14.3"] },
    { "id": 25, "tasks": ["14.4"] },
    { "id": 26, "tasks": ["14.5"] },
    { "id": 27, "tasks": ["14.6"] },
    { "id": 28, "tasks": ["15"] }
  ]
}
```
