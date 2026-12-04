# Implementation Plan: Code health

## Overview

This plan carries out the refactor in `design.md` in the order the review asks for: a baseline first, then the review's five changes (Compose split, shared press handling, one controller pattern, one storage path, dead code), then findings 8 to 13, then the resolution, documents and final verification. The code is TypeScript throughout, as in the design.

Every task leaves `npm run check` green. Each numbered group ends with a checkpoint that runs the full `npm run check`. Rules that apply to every task:

- **Tests are never weakened.** An Existing_Test may only be moved, split, renamed or given named helpers and constants that produce the same values (Requirement 2.3 to 2.6). If a change would alter an Assertion, keep the behaviour and note the finding part for the Resolution section.
- **No visual change.** CSS changes only where a file move needs a new import path (Requirement 2.7).
- **File tools only.** Create and edit files with the write and str_replace tools, never shell redirection, so the file hooks run (Requirement 2.13).
- **Small commits.** One logical change per commit, with an imperative message (for example "Add menu navigator"). Committing is left to the person running the tasks.

## Tasks

- [x] 1. Record the baseline
  - [x] 1.1 Measure the baseline before changing any file
    - Run `npm run check` and note the unit test file count, test count and perf test count, and whether it passes
    - Run `npm run test:e2e` and note the passed, skipped and failed counts, and whether it passes
    - Count lines (`wc -l`) of `compose-controller.ts`, `learn-controller.ts`, `settings-controller.ts`, `alarm-controller.ts`, `phrases-controller.ts`, `scan-screen-controller.ts`, `phrases-nav.ts` and `settings-nav.ts`
    - Run `npx --yes knip@6.51.0` with its defaults and no config file, and note the unused file, unused export, unused exported type, duplicate export and unused dependency counts. Do not install knip or add a config in this task
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6_
  - [x] 1.2 Write the baseline row to `docs/build-log.md`
    - Add a row that names the code-health spec and holds every number from 1.1
    - This is the first file changed by the spec. Commit it alone ("Record code-health baseline")
    - _Requirements: 1.7, 22.4_
  - [x] 1.3 Checkpoint: run the full `npm run check`
    - Ensure all tests pass, ask the user if questions arise.

- [x] 2. Split the Compose controller (finding 1)
  - [x] 2.1 Add the pure menu navigator in `src/ui/compose/menu-nav.ts`
    - Declare `MenuState`, `MenuContext`, `MenuGesture`, `MenuEffect`, `MenuResult` and `INITIAL_MENU_STATE` as in the design
    - Implement `menuReduce` (open, next, choose, back, leave confirmation, leave submenu) over `scanReduce`, returning the next state, the `MenuView` and the effects for announcements, sound cues, the action to run and the close
    - Implement `menuView`, producing exactly the `MenuView` the Compose screen renders today
    - Import only `../../engine` and local types: nothing from React, the DOM, `src/speech`, `src/state` or `src/app`
    - Not wired into the controller yet, so no behaviour changes
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6_
  - [x]* 2.2 Write property test for menu scan bounds
    - **Property 1: Menu scan stays in bounds**
    - In `src/ui/compose/menu-nav.property.test.ts`, at least 100 runs, tagged `Feature: code-health, Property 1`
    - **Validates: Requirements 3.8**
  - [x]* 2.3 Write property test for menu scan wrapping
    - **Property 2: Menu scan wraps**
    - Same file as 2.2
    - **Validates: Requirements 3.9**
  - [x]* 2.4 Write property test for the one way back
    - **Property 3: One way back from an open menu**
    - Same file as 2.2
    - **Validates: Requirements 3.10**
  - [x] 2.5 Add the suggestion tracker in `src/ui/compose/suggestion-tracker.ts`
    - Implement `createSuggestionTracker(service?)` with `views(message)`, memoised by message and list, and `announcementFor(message)`, producing the same text the controller builds today
    - With no service wired, report no suggestions and no announcement
    - Not wired into the controller yet
    - _Requirements: 5.1, 5.2, 5.3_
  - [x]* 2.6 Write unit tests for the suggestion tracker
    - Memoised views return the same array for the same message and list; no service gives no suggestions and no announcement
    - _Requirements: 5.1, 5.3_
  - [x] 2.7 Add the Compose actions in `src/ui/compose/compose-actions.ts`
    - Implement every `ComposeControllerActions` method the menu registry calls (apply a command, close the menu, accept a suggestion, clear learned words, navigate, raise the alarm), each returning an `ActionOutcome` value
    - A stale suggestion returns the override "That suggestion no longer fits. Menu closed."; clearing learned words returns "Learned words cleared. Menu closed." and sets the learned-cleared notice
    - Not wired into the controller yet
    - _Requirements: 4.3, 4.5, 4.6, 5.4_
  - [x]* 2.8 Write unit tests for the Compose actions
    - One test per outcome type: none, announce override (stale suggestion, learned words cleared) and navigate
    - _Requirements: 4.3, 4.5, 4.6_
  - [x] 2.9 Rewrite `compose-controller.ts` as a connector over the navigator, tracker and actions
    - Drive the menu through `menuReduce` and carry out its effects; run the chosen item against `Compose_Actions` and apply the returned outcome
    - Delete the `choiceAnnouncement` and `pendingNavigation` side channels
    - For a navigate outcome: play the "item chosen" cue, close the menu, publish the closed snapshot, then notify navigation listeners, in that order
    - Get menu gestures from `scanGesture` in place of the direct `classifyPress` call
    - Join the tracker's suggestions text to the letter announcement in the same live-region update
    - Press handling and the keyer step stay as they are; they move in tasks 3.5 and 4.8
    - Write the switch path (menu closed and menu open) in the header comment
    - The existing `compose-controller.test.ts` passes with no Assertion changed
    - _Requirements: 3.7, 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 5.2, 5.5, 5.7, 10.7, 2.2, 2.4_
  - [x]* 2.10 Write property test for preserved menu behaviour
    - **Property 4: Menu behaviour is preserved**
    - Compare the controller's highlighted indices, announcement texts, sound cues and navigation requests against a reference model of the commit 24c1567 rules, for arbitrary gesture sequences over arbitrary frozen item lists
    - **Validates: Requirements 3.7, 4.4**
  - [x] 2.11 Checkpoint: run the full `npm run check`
    - Ensure all tests pass, ask the user if questions arise.

- [x] 3. Share press handling, emitters and announcers (finding 2)
  - [x] 3.1 Add `createEmitter` and `createAnnouncer` in `src/ui/shared/emitter.ts`
    - `emit` calls the listeners captured at the start of the call, so a listener that unsubscribes mid-emit does not stop the others
    - `announce(text)` returns a `LiveAnnouncement` whose id is one greater than the previous; `current()` returns the latest
    - Import nothing from React or the DOM
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.7_
  - [x]* 3.2 Write property test for the emitter and announcer
    - **Property 6: Emitter completeness and strictly increasing announcer ids**
    - In `src/ui/shared/emitter.property.test.ts`
    - **Validates: Requirements 7.1, 7.2, 7.3, 7.4**
  - [x] 3.3 Extend `createSwitchPresses` with the raw-key channel and the frame-cancel decision
    - Add the optional `rawKeys` source sharing one press slot and the same `ensureRunning`, sidetone, sounder and snapshot sequence on down, and the same stop on up
    - Ignore a second down from a channel that is already down, and an up with no matching down
    - On every up, cancel any queued frame, then call `schedule()`, which asks for a frame only while a press is down or `wantsFrames()` is true (design Decision 1)
    - On interrupt drop the press unclassified, stop the sidetone and cancel the frame; on `stop` also stop the hub and remove every subscription
    - Declare the in-progress `Press` type here beside `FinishedPress`
    - Record the frame-cancel decision and its reason in the header comment
    - Learn and the scan-screen controller, the current users, keep passing unchanged
    - _Requirements: 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8, 6.9, 6.10, 15.3_
  - [x]* 3.4 Write property test for the press invariant
    - **Property 5: Press handling invariant**
    - In `src/ui/shared/switch-presses.property.test.ts`, over hub and raw-key downs, ups, frames and interrupts with non-decreasing timestamps
    - **Validates: Requirements 6.3, 6.4, 6.8, 6.11**
  - [x] 3.5 Move the Compose controller onto `createSwitchPresses`, the emitter and the announcer
    - Delete its own down, up, frame, interrupt and lifecycle handling, its `Press` copy, its listener sets and its announcement counter
    - Compose tests pass unchanged, including "at most one frame while a letter is pending"
    - _Requirements: 6.1, 6.8, 7.5, 7.6, 15.3, 2.4_
  - [x] 3.6 Move the Phrases controller onto `createSwitchPresses`, the emitter and the announcer
    - Delete its own press handling (including its local frame cancel, now in the shared helper), its `Press` copy, listener sets and counter
    - `phrases-controller.test.ts` passes unchanged, including no pending frame after the up of a down-only press
    - _Requirements: 6.1, 6.8, 6.10, 7.5, 7.6, 15.3_
  - [x] 3.7 Move the Settings controller onto `createSwitchPresses` with the raw-key channel, the emitter and the announcer
    - Feed key capture and the switch check through `rawKeys`; their handlers stay in the controller until task 4.9
    - Delete its own press handling, its `Press` copy, listener sets and counter
    - _Requirements: 6.1, 6.2, 7.5, 7.6, 15.3_
  - [x] 3.8 Move the Learn, Alarm and scan-screen controllers' listener sets and announcement counters onto the emitter and announcer
    - Covers snapshot, leave, alarm, navigate and Learn opening listeners
    - _Requirements: 7.5, 7.6_
  - [x] 3.9 Checkpoint: run the full `npm run check`
    - Ensure all tests pass, ask the user if questions arise.

- [x] 4. One controller pattern and the keyer step (findings 3, 4, 5)
  - [x] 4.1 Add `keyWithSession` to `src/compose/session.ts`
    - Read `session.timing(source)`, run `keyerReduce`, store the returned adaptive state with `session.setAdaptive`, and return the new keyer state and outputs
    - No clock or timer; callers are switched in 4.6 and 4.8
    - _Requirements: 10.1, 2.9_
  - [x] 4.2 Write the model-based property test for `keyWithSession`
    - **Property 9: keyWithSession matches keyerReduce and stores the adaptive state**
    - In `src/compose/session.property.test.ts`. Required, not optional
    - **Validates: Requirements 10.1, 10.3**
  - [x] 4.3 Add the Learn navigator, the lesson event mapper and `withGuidance`
    - `src/ui/learn/learn-nav.ts`: pure navigator for the lesson list and guide end over `scanReduce`, with the "Start talking", "Lessons" and "Close" labels read from `learn-views.ts`
    - `src/ui/learn/keyer-to-lesson.ts`: `lessonEventFor(output)` returning a lesson event, `"alarm"` or `null`
    - `withGuidance(view, text)` in `learn-views.ts`, for both the guide and a lesson, with no type assertion
    - _Requirements: 8.1, 8.2, 8.3, 8.4_
  - [x]* 4.4 Write property test for the lesson event mapper
    - **Property 7: Each keyer output maps to one lesson meaning**
    - In `src/ui/learn/keyer-to-lesson.property.test.ts`
    - **Validates: Requirements 8.3, 8.7**
  - [x]* 4.5 Write property test for the Learn list scan
    - **Property 8: Learn list scan stays in bounds**
    - In `src/ui/learn/learn-nav.property.test.ts`
    - **Validates: Requirements 8.8**
  - [x] 4.6 Rewrite `learn-controller.ts` as a connector
    - Use the Learn navigator, `lessonEventFor`, `withGuidance`, `keyWithSession`, `createSwitchPresses`, the emitter and the announcer; delete the two `as LearnView` casts and the hard-coded label list
    - Existing Learn tests pass unchanged: same views, announcements, spoken text, saved progress and leave requests
    - _Requirements: 8.4, 8.5, 8.6, 10.2, 10.4, 10.8, 2.4_
  - [x] 4.7 Write Learn controller tests, one per effect type and output kind
    - Drive by switch presses only. Build key sequences with the engine `encode()`; task 7.8 folds them into `keyText`
    - Cover moving through the lesson list, opening a lesson, a right letter, a wrong letter, SOS raising the alarm, finishing a lesson, finishing the guide, and long hold leaving. Required, not optional
    - _Requirements: 8.6, 20.8, 20.10_
  - [x] 4.8 Run every Compose keyer event through `keyWithSession`
    - Delete the controller's own `session.timing` / `keyerReduce` / `setAdaptive` sequence
    - _Requirements: 10.2, 10.8_
  - [x] 4.9 Add the Settings checks and timing guard, and make the Settings controller a connector
    - `src/ui/settings/settings-checks.ts`: owns the raw keys, raw down time, switch check progress and enabled-sources changes; `enter(view)`, `leave()`, `onRawDown`, `onRawUp`. The `classifyPress` call for the switch check moves here
    - Restore enabled sources from stored settings on leave and on stop through one code path
    - `src/ui/settings/timing-guard.ts`: owns the adaptive snapshot and editor timing for the number editor and the timing check, and restores the snapshot on Undo
    - Settings controller wires `settings-nav.ts`, both modules, `createSwitchPresses`, the emitter and the announcer
    - Existing Settings tests pass unchanged
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 10.4, 2.4_
  - [x] 4.10 Write Settings controller tests for the checks, Reset everything and every effect type
    - Drive by switch presses only: the switch check, the timing check (including Undo restoring timing), Reset everything with its confirmation, and one test per effect type the controller handles. Required, not optional
    - _Requirements: 9.8, 20.9, 20.10_
  - [x] 4.11 Move the scan-screen controller's direct `scanReduce` call into a pure helper
    - Put the next-item step in a small pure module under `src/ui/shared` (not a `*-controller.ts` file), with the same announcement and index behaviour
    - _Requirements: 10.4, 10.6_
  - [x] 4.12 Extend `src/compose/layering.test.ts` to controllers
    - Scan every `src/ui/**/*-controller.ts` file as well as every `.tsx` file under `src/ui` for direct calls to `decode`, `classify`, `classifyPress`, `effectiveTiming`, `keyerReduce` and `scanReduce`, and name the offending file on failure
    - Leave the existing `src/compose` and `src/compose/suggest` rules exactly as they are
    - _Requirements: 10.5, 10.6_
  - [x] 4.13 Checkpoint: run the full `npm run check`
    - Ensure all tests pass, ask the user if questions arise.

- [x] 5. One storage path for every store (finding 6)
  - [x] 5.1 Add `createValueStore` to `src/state/guarded-storage.ts`
    - `get`, `set`, `clear` and `persistence()` for one stored value with a version and a `parse` that migrates, sanitises and never throws
    - Keep this file's `resolveStorage` as the only one in `src/state`. Each fallback catch carries a one-line reason
    - _Requirements: 11.1, 11.4, 11.7, 19.1_
  - [x] 5.2 Rewrite the welcome choice, learn progress and offline note stores over `createValueStore`
    - Same keys and stored bytes: `{ "version": 1, "chosen": … }`, `{ "version": 1, "progress": … }` and `"1"`
    - A failed read or write reports `"memory-only"` from `persistence()`
    - Delete their own `resolveStorage` and try/catch copies. Existing tests pass unchanged
    - _Requirements: 11.1, 11.5, 11.6, 11.7, 11.8, 19.2, 2.12_
  - [x] 5.3 Make the vocabulary store generic over injected rules
    - `createVocabularyStore(rules, storage?)` with the `VocabularyRules` interface from the design, still Zustand `persist`; `VocabularyView` and `VocabularyStore` stay in `src/state/vocabulary-store.ts`
    - Add `createVocabularyRules(limits)` and `vocabularyCounts(state)` beside the reducers (still in `src/state/vocabulary.ts` for now)
    - Add `src/app/vocabulary.ts` with `createVocabulary(storage?)`, and call it from `src/app/services.ts`
    - Create `src/ui/shared/test-helpers.ts` with `createTestVocabularyStore(storage = memoryStorage())` and switch the UI tests to it (a named setup helper making the same store)
    - _Requirements: 11.2, 11.8, 2.5_
  - [x] 5.4 Persist the vocabulary store through `guardedStorage`
    - Use `guardedStorage(resolved, VOCABULARY_VERSION, flags)` and add `persistence()`; delete `safeStorage` and the store's `resolveStorage` copy
    - The envelope under `sounder:v1:vocabulary` is byte-for-byte as before
    - Add an example test that malformed stored JSON opens as an empty store
    - _Requirements: 11.1, 11.2, 11.3, 11.6, 11.7, 11.8_
  - [x] 5.5 Move the vocabulary model to `src/compose/vocabulary.ts` and move its tests
    - Move the types, reducers, serialiser, sanitiser, `createVocabularyRules` and `vocabularyCounts` verbatim; it imports `./suggest/learn` and `./suggest/tokens`
    - Move `src/state/vocabulary-store.test.ts` to `src/app/vocabulary.test.ts` and the store-based cases of `src/state/vocabulary.property.test.ts` to `src/app/vocabulary.property.test.ts`; move the pure reducer properties to `src/compose/vocabulary.property.test.ts`. Only import paths and store-building calls change
    - Update `src/state/index.ts` (drop reducer re-exports), `src/compose/index.ts` and importers
    - After this task no file in `src/state` imports `src/compose`
    - _Requirements: 12.1, 12.2, 2.4, 2.5_
  - [x]* 5.6 Write property test for the store round trip
    - **Property 10: Persisted store round trip**
    - Beside each store; for vocabulary in `src/app/vocabulary.property.test.ts`
    - **Validates: Requirements 11.8, 11.9**
  - [x] 5.7 Write property and example tests for the newer-version guard
    - **Property 11: Newer-version data is never overwritten**
    - For every Persisted_Store key: stored text stays byte-for-byte unchanged and `persistence()` reports `"memory-only"`. Add an example test that vocabulary written by a newer version is kept and the session runs in memory. Required, not optional
    - **Validates: Requirements 11.3, 11.7, 11.10**
  - [x]* 5.8 Write property test for the vocabulary rules wiring
    - **Property 12: The vocabulary store follows its rules**
    - In `src/app/vocabulary.property.test.ts`
    - **Validates: Requirements 2.1, 11.2, 11.8**
  - [x] 5.9 Add the `state` must not import `compose` rule to `src/compose/layering.test.ts`
    - Fail and name the file when any file in `src/state`, production or test, imports `src/compose`
    - _Requirements: 12.1, 12.3_
  - [x] 5.10 Checkpoint: run the full `npm run check`
    - Ensure all tests pass, ask the user if questions arise.

- [x] 6. Knip and dead code (findings 7 and 14)
  - [x] 6.1 Add knip and `knip.json`
    - `npm install --save-dev --save-exact knip@6.51.0`
    - Write `knip.json` with the design's `entry` and `project` lists; any ignore gets a `//` reason comment on the line above it, and only for a real false positive
    - Run `npx knip` and keep its report for 6.4 and 6.5. Do not add it to `npm run check` yet
    - Confirm `npm run format:check` passes on `knip.json`
    - _Requirements: 13.1, 13.2, 13.5_
  - [x] 6.2 Delete the path aliases
    - Remove `@engine`, `@input`, `@compose`, `@speech`, `@state`, `@data`, `@ui` and `@app` from `tsconfig.json` `paths`, `vite.config.ts` and `vitest.config.ts` `resolve.alias`
    - _Requirements: 14.7_
  - [x] 6.3 Use one screen import style in `App.tsx`
    - Import every screen component by deep path, matching the existing Compose and Phrases imports; delete the screen barrels this leaves unused (`src/ui/compose/index.ts`, `src/ui/phrases/index.ts` and any others knip then reports)
    - Import `NavigationTarget` from the module that declares it
    - _Requirements: 14.6, 14.1_
  - [x] 6.4 Remove dead files, exports, types and test helpers
    - Delete every file knip reports unused; drop `export` from names used only in their own file
    - Delete the unused test helpers (`FakeDocumentTarget`, `GENERATED_KEYS`, `TEST_BLOCKLIST`, `commandArb`, `keyerOutputArb`, `RIG_WORD_LIST`, `createFakeTarget`, `visibleCharacterArb` and the `createFakeSound` re-export) unless a later task puts one into use
    - Give each value in `src/compose/test-helpers.ts` one exported name
    - The engine and input public export lists in the layering test stay unchanged
    - _Requirements: 14.1, 14.2, 14.3, 14.4, 14.8_
  - [x] 6.5 Trim the barrels
    - `src/state`, `src/speech`, `src/compose/suggest`, `src/ui/alarm` and `src/compose` re-export only names imported from outside their folder
    - _Requirements: 14.5_
  - [x] 6.6 Add knip to `npm run check`
    - `"check": "tsc --noEmit && eslint . && npm run format:check && npm run test && knip"`, failing on any unused file, export, exported type, duplicate export or dependency
    - Add the knip step to the README commands table; `tools/repository-docs.test.ts` keeps passing
    - _Requirements: 13.3, 13.4, 13.6, 22.2_
  - [x] 6.7 Checkpoint: run the full `npm run check`, now including knip
    - Ensure all tests pass, ask the user if questions arise.

- [x] 7. Types, size, names, comments, catch blocks and tests (findings 8 to 13)
  - [x] 7.1 Declare shared types once with no stale re-exports
    - Replace `Announcement` with `LiveAnnouncement` everywhere and delete `Announcement`
    - Move `WallClock` to `src/ui/shared/wall-clock.ts` and import it from there; delete the controller re-exports
    - Confirm no controller still declares a `Press` copy; remove the `ComposeHub` and `ScreenHub` re-exports from the Compose controller and any other re-export kept only for earlier importers
    - _Requirements: 15.1, 15.2, 15.3, 15.4_
  - [x] 7.2 Give the navigator types distinct names
    - `MenuResult`, `PhrasesNavResult`, `SettingsNavResult`, `LearnNavResult` and matching input and initial-view names, or one shared scan type set in `src/ui/shared`
    - _Requirements: 15.5_
  - [x] 7.3 Move shared test fakes to `src/ui/shared/test-helpers.ts`
    - `createFakeScreenHub`, the fake sound, `createFakeClock`, `createFakeScheduler` and any other fake used by more than one screen's tests
    - No screen's test helpers import another screen's. Only imports change in the tests
    - _Requirements: 15.6, 15.7, 2.5_
  - [x] 7.4 Settle every long file
    - Confirm every controller is at most 300 lines and the Compose controller at most 200 (moving exported types to `compose-controller-types.ts` if needed)
    - Add a one-line header reason to `phrases-nav.ts`, `settings-nav.ts`, `settings-model.ts`, `settings-views.ts`, `keyer.ts`, `sound-service.ts`, `alarm-controller.ts` if still over 300, and any other non-test file over 300 lines
    - _Requirements: 5.6, 16.1, 16.2, 16.3, 16.4_
  - [x] 7.5 Replace abbreviations and glossary names
    - `ctx` to `context` in the settings and phrases navigators, `ctx` to `audio` in `sound-service.ts`, `cur` to `current` in `keyer.ts`, `cb` to `candidateB` in `rank.ts`, single-letter `v` to `view`; search source and tests for any other abbreviation outside `ms`, `id`, `wpm` and `url`
    - Write Number_Editor, Key_Capture, Switch_Check, Hold_Meter, Stop_Button, Lesson_List and other underscored glossary names as plain words in comments and test names
    - Renames only; no Assertion changes
    - _Requirements: 17.1, 17.2, 17.3, 17.4, 17.5_
  - [x] 7.6 Rewrite comments to say why
    - Remove "as before", spec requirement, decision and task numbers, and comments that restate their line
    - Rewrite the Alarm controller header (why it is the only hub subscriber, how interrupts are deferred, why a press begun before the alarm is ignored) and the Settings controller header (why it exists, its switch path)
    - Rename the test whose name contains "as before" for what the operator experiences, Assertion unchanged
    - _Requirements: 18.1, 18.2, 18.3, 18.4, 18.5, 18.6_
  - [x] 7.7 Give every fallback catch its reason
    - Add a one-line "why this is safe" comment to every fallback catch in `src/` and `tools/`, including each location the review lists; no empty catch without a comment
    - _Requirements: 19.1, 19.3_
  - [x] 7.8 Compute Morse and press lengths with named helpers
    - Add `TAP_MS`, `HOLD_MS` and `LONG_HOLD_MS`, each equal to the literal it replaces, and a `keyText(rig, text)` helper built on `encode()`
    - Replace bare press lengths (120, 720, 800, 1100, 2500 and others) in press calls; delete the Learn `MORSE` table and the Compose `W`, `T`, `R`, `A`, `N` and `AR` constants
    - Same inputs, same expected values
    - _Requirements: 20.1, 20.2, 20.3, 20.4, 2.5_
  - [x] 7.9 Split the Compose controller tests by area and by behaviour
    - Split `compose-controller.test.ts` into `compose-controller-keying.test.ts`, `compose-controller-menu.test.ts`, `compose-controller-suggestions.test.ts` and `compose-controller-lifecycle.test.ts`, each under 400 lines, with the shared rig in `src/ui/compose/test-helpers.ts`
    - Split the Clear learned words test into four: Cancel, long hold, confirming, and the notice lasting until the next press
    - Replace the test that patches `service.compute` and `sound.playLetterCommitted` with one that checks the letter cue is in `sound.calls` when the suggestions announcement appears, checking the same operator outcome
    - The test count may only grow; together the split tests assert what the originals did
    - _Requirements: 20.5, 20.6, 20.7, 20.10, 2.5_
  - [x] 7.10 Checkpoint: run the full `npm run check`
    - Ensure all tests pass, ask the user if questions arise.

- [x] 8. Resolution, documents and final verification
  - [x] 8.1 Append the Resolution section to `docs/reviews/2026-12-03-code-review.md`
    - One or two lines per finding, 1 to 14 in order, naming the new files or what was deliberately left and why
    - Under finding 2, state the frame-cancel decision (cancel on up, then reschedule only while wanted) and its reason
    - Append only: the findings, checks and summary stay byte-for-byte unchanged
    - _Requirements: 6.9, 21.1, 21.2, 21.3, 21.4_
  - [x] 8.2 Update `README.md` where the structure changed
    - Describe only files and features that exist, including the "Learned words" line naming `src/compose/vocabulary.ts` and `src/state/vocabulary-store.ts`, and the new shared modules
    - `tools/repository-docs.test.ts` keeps passing
    - _Requirements: 22.1, 22.2_
  - [x] 8.3 Run the final verification
    - Run `npm run check` (with knip) and `npm run test:e2e`; run `npx knip` for the final counts and `wc -l` on the same files as 1.1
    - Compare with the baseline: no fewer end-to-end passes, no more skips, unit and perf counts at least the baseline
    - _Requirements: 23.1, 23.2, 23.3, 23.4_
  - [x] 8.4 Record the results in `docs/build-log.md`
    - Controller line counts before and after, final test counts, knip counts before and after, and the frame-cancel decision with its reason
    - _Requirements: 6.9, 22.3, 22.4, 22.5_
  - [x] 8.5 Final checkpoint: run the full `npm run check` and `npm run test:e2e`
    - Ensure all tests pass, ask the user if questions arise.
  - [x] 8.6 Write the closing summary
    - Unit, perf and end-to-end test counts before and after; every controller's line count before and after; knip unused files, exports, exported types, duplicate exports and dependencies before and after
    - List every point the implementer is unsure about and every finding part deliberately left
    - _Requirements: 23.5, 23.6, 23.7, 23.8_

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster pass. The `keyWithSession` model test (4.2), the Learn and Settings controller tests (4.7, 4.10) and the newer-version guard tests (5.7) are required.
- The design's migration list puts `wall-clock.ts` early and the layering extension after storage. This plan follows the user's group order instead: the controller rule lands in group 4 and the `state` rule in group 5, each after the code it checks is clean, and `WallClock` moves in group 7.
- After task 2.9 the Compose controller still carries its own press handling and keyer step, so it reaches its 200-line target only after tasks 3.5 and 4.8. Task 7.4 confirms the final size.
- Knip joins `npm run check` in task 6.6, so every later task must keep the knip report clean.
- A failing property test is a finding: keep its shrunk counter-example as a regression test.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2"] },
    { "id": 2, "tasks": ["1.3"] },
    { "id": 3, "tasks": ["2.1"] },
    { "id": 4, "tasks": ["2.2", "2.5"] },
    { "id": 5, "tasks": ["2.3", "2.6", "2.7"] },
    { "id": 6, "tasks": ["2.4", "2.8"] },
    { "id": 7, "tasks": ["2.9"] },
    { "id": 8, "tasks": ["2.10"] },
    { "id": 9, "tasks": ["2.11"] },
    { "id": 10, "tasks": ["3.1", "3.3"] },
    { "id": 11, "tasks": ["3.2", "3.4"] },
    { "id": 12, "tasks": ["3.5"] },
    { "id": 13, "tasks": ["3.6"] },
    { "id": 14, "tasks": ["3.7"] },
    { "id": 15, "tasks": ["3.8"] },
    { "id": 16, "tasks": ["3.9"] },
    { "id": 17, "tasks": ["4.1"] },
    { "id": 18, "tasks": ["4.2", "4.3"] },
    { "id": 19, "tasks": ["4.4", "4.5", "4.6"] },
    { "id": 20, "tasks": ["4.7", "4.8"] },
    { "id": 21, "tasks": ["4.9"] },
    { "id": 22, "tasks": ["4.10", "4.11"] },
    { "id": 23, "tasks": ["4.12"] },
    { "id": 24, "tasks": ["4.13"] },
    { "id": 25, "tasks": ["5.1"] },
    { "id": 26, "tasks": ["5.2"] },
    { "id": 27, "tasks": ["5.3"] },
    { "id": 28, "tasks": ["5.4"] },
    { "id": 29, "tasks": ["5.5"] },
    { "id": 30, "tasks": ["5.6"] },
    { "id": 31, "tasks": ["5.7"] },
    { "id": 32, "tasks": ["5.8", "5.9"] },
    { "id": 33, "tasks": ["5.10"] },
    { "id": 34, "tasks": ["6.1"] },
    { "id": 35, "tasks": ["6.2", "6.3"] },
    { "id": 36, "tasks": ["6.4"] },
    { "id": 37, "tasks": ["6.5"] },
    { "id": 38, "tasks": ["6.6"] },
    { "id": 39, "tasks": ["6.7"] },
    { "id": 40, "tasks": ["7.1"] },
    { "id": 41, "tasks": ["7.2"] },
    { "id": 42, "tasks": ["7.3"] },
    { "id": 43, "tasks": ["7.4"] },
    { "id": 44, "tasks": ["7.5"] },
    { "id": 45, "tasks": ["7.6"] },
    { "id": 46, "tasks": ["7.7"] },
    { "id": 47, "tasks": ["7.8"] },
    { "id": 48, "tasks": ["7.9"] },
    { "id": 49, "tasks": ["7.10"] },
    { "id": 50, "tasks": ["8.1", "8.2"] },
    { "id": 51, "tasks": ["8.3"] },
    { "id": 52, "tasks": ["8.4"] },
    { "id": 53, "tasks": ["8.5"] },
    { "id": 54, "tasks": ["8.6"] }
  ]
}
```
