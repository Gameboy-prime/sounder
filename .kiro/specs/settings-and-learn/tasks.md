# Implementation Plan: Settings and Learn

## Overview

Part A (Code style) comes first and is finished before any Part B task starts (Requirement 7.2).
Part B then builds the pure modules and their property tests first (settings store, step sets,
value stepper, pulse limiter, lesson engine, learn stores, Session timing methods), then the
controllers, then the React screens, then the wiring in the App, and ends with Space-only
end-to-end tests, the screenshot review, the README and a final checkpoint. All code is
TypeScript, as in the design.

### Standing instructions for the implementer

- Tick each task in this file as soon as it is finished.
- Append one row per finished task to `docs/build-log.md`, in the existing table format
  (`| date | task | what changed | surprises and findings |`), under a `settings-and-learn`
  table. The `build-log` PostTaskExec hook does this; check the row is there and add it if not.
- Create and edit files with Kiro's file tools (write, str_replace), never with shell
  redirection (`cat >`, `echo >`, `tee`, `sed -i`). The single exception is the one-time
  `npm run format` run in task 1.3.
- Follow the Code style section of `.kiro/steering/tech.md` once task 3 has added it.
- Ignore the `sounder-kickoff/` folder. Do not read from it or change it.
- Do not commit. Leave all changes in the working tree.
- Property tests and the end-to-end tests are required (Requirements 31 and 32), so they are not
  marked optional. Only supplementary example and component tests carry `*`.
- A failing property test is a finding: keep the shrunk counter-example as a regression test and
  record it in the build log. Never weaken a property to make it pass.

## Tasks

### Code style

- [x] 1. Enforce Prettier at width 100
  - [x] 1.1 Update Prettier configuration and scripts
    - In `.prettierrc` set `printWidth` to 100; keep `semi`, `singleQuote`, `trailingComma`, `tabWidth` and `useTabs` unchanged
    - In `package.json` add `format` (`prettier --write .`) and `format:check` (`prettier --check .`); make `check` run typecheck, ESLint, `format:check` and unit tests, failing when any fails
    - Set `.prettierignore` to `dist`, `node_modules`, `sounder-kickoff`, `test-results`, `playwright-report` and `.kiro`
    - Generated data files are made Prettier-clean in 1.2 rather than ignored (Decision 22). Only if a generated file cannot be made clean, add it to `.prettierignore` and record why in the build log
    - _Requirements: 1.1, 1.2, 1.3, 1.4_
  - [x] 1.2 Make the word-list generator output Prettier-clean
    - In `tools/word-list/build-word-list.mjs`, change `renderBlocklist` to print one word per line; keep `word-list.ts` as a template literal
    - Re-run the generator and confirm `npx prettier --check src/data/word-list.ts src/data/blocklist.ts` passes with no change
    - _Requirements: 1.5_
  - [x] 1.3 Run the one-time format and pass the check
    - Run `npm run format` once from the shell (the only permitted shell write)
    - Run `npm run check` and fix anything it reports until it passes, with `format:check` included
    - _Requirements: 1.6_

- [x] 2. Add the format-on-save hook
  - Create `.kiro/hooks/format-on-save.json` (the createHook tool may be used): trigger `PostFileSave`, matcher accepting only `.ts`, `.tsx`, `.css` and `.mjs` files under `src/`, `tests/` and `tools/`, command `npx prettier --write {{filePath}}` on the one saved file, timeout 15 seconds or less
  - Check the matcher regex against sample paths (matching and non-matching, such as `README.md`, `src/data/x.json`, `docs/a.ts`)
  - _Requirements: 2.1, 2.2, 2.3_

- [x] 3. Write the Code style section in tech.md
  - Add a "Code style" section to `.kiro/steering/tech.md`, no more than 25 lines, covering: domain vocabulary names from `structure.md` and `morse-engine.md` with only well-known abbreviations; one responsibility per module and one task per function; split past about 60 lines or many unrelated pieces of state; files over about 300 lines (excluding tests and generated data) need a stated reason; pure logic in plain TypeScript modules with tests and React components that render and forward events only; comments explain why; no commented-out code, dead code, unused exports or stray debug logging; errors handled where they can be acted on, with a message saying what happened and what to do, and no empty catch blocks; tests read as specifications, one behaviour each, no logic copied from the code under test
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7_

- [x] 4. Add the read-only code-reviewer agent
  - Look up the current Kiro custom agent configuration reference through the docs MCP server and check every field name before writing
  - Create `.kiro/agents/code-reviewer.json` in the same format as `.kiro/agents/switch-auditor.json`
  - Resources: every file in `.kiro/steering`, `README.md` and `docs/build-log.md`
  - Allow file reads and the shell commands `npm run check`, `tsc`, `eslint`, `prettier --check`, `npx knip` and other read-only commands; deny the write tool in both `tools` and `permissions`, and deny shell commands that write, move or delete files or change git state
  - Prompt: review `src`, `tests`, `tools` and configuration against the Code style section, the layering in `structure.md` and `one-switch.md`; list the issues to look for named in Requirement 4.6 (including `src/ui/compose/compose-controller.ts` as the example); exclude formatting and taste with no concrete cost; output a numbered list by impact with file and line range, what is wrong, why it matters to a reader and a concrete change, ending with the five changes that would most improve how the code reads
  - Do not run the agent in this session
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8_

- [x] 5. Fix the Node version
  - Set `engines.node` to `"^24 || ^26"` in `package.json`
  - Do not edit anything under `.github/workflows`: the push token cannot change workflow files. The workflows keep `node-version-file`, which resolves the range to the newest 26.x
  - _Requirements: 5.1, 5.2_

- [x] 6. Remove the ghost operator
  - Remove every ghost operator mention from `README.md` (the stretch feature line and the `tools/` tree entry) and from `.kiro/steering` (`product.md`, `structure.md`, `morse-engine.md`)
  - In `morse-engine.md`, drop `tools/ghost-operator/**` from `fileMatchPattern` and keep `src/engine/**`, `src/input/**` and `src/compose/**`
  - Delete the empty `tools/ghost-operator` folder
  - Add a unit test asserting the folder does not exist and that `README.md` and the steering files contain no "ghost operator" or "ghost-operator" text (the "No ghosts, pumpkins" line in `design-language.md` is about decoration and must not trip the test)
  - _Requirements: 6.1, 6.2, 6.3_

- [x] 7. Checkpoint: Part A complete
  - Run `npm run check` (with `format:check`); confirm every Part A task has its build log row. Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 7.1, 7.2_

### Settings and learn: pure modules

- [x] 8. Extend the settings store to version 2
  - [x] 8.1 Implement the `Settings` type, defaults, sanitiser and migration
    - In `src/state/settings-store.ts` (and `src/state/types.ts` if types live there) define `Settings`, `TimingSettings`, `KeyboardKeys`, `Theme`, `ReducedMotionSetting` as in the design's Data Models
    - Raise the persisted version to 2 under `sounder:v1:compose-settings`; widen `sanitiseSettings` to every field, running timing through `clampTimingConfig`; migrate version 1 (keep sound mode, voice, keying mode; raise text scale below 1.0 to 1.0; defaults for new fields); for a version above 2 use defaults in memory and leave storage untouched
    - Add the typed setters, `resetVoiceSoundDisplay`, `subscribe` and `persistence()` from the `SettingsStore` interface; a failed write keeps the value in memory and reports `"memory-only"`; writes happen synchronously so they land before the next frame
    - Keep the store free of `src/ui` imports; export it through `src/state/index.ts`; update existing callers of the old four-field store
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 9.8, 9.11, 10.1_
  - [x] 8.2 Write property test for settings migration validity
    - **Property 1: Settings migration always yields valid settings**
    - In `src/state/settings-store.property.test.ts`, arbitrary stored values and versions 0 to 2; every field valid and in range, every timing value unchanged by `clampTimingConfig`, no throw; at least 100 runs
    - **Validates: Requirements 9.9, 9.6**
  - [x] 8.3 Write property test for settings round trip
    - **Property 2: Settings round trip**
    - Same file; arbitrary valid `Settings`, serialise, read back and sanitise, compare equal (sets compared by members)
    - **Validates: Requirements 9.10**
  - [x]* 8.4 Write example tests for migration and persistence
    - Version 1 value, text scale 0.5 raised to 1.0, each malformed field replaced alone, version 3 left in storage, write failure gives `"memory-only"`, `resetVoiceSoundDisplay` keeps Input and Timing
    - _Requirements: 9.5, 9.6, 9.7, 9.8_

- [x] 9. Build the step sets and value stepper
  - [x] 9.1 Implement `value-stepper.ts`
    - `stepValue(set, current)` in `src/ui/settings/value-stepper.ts`: next member, wrap after the last, a between-steps value snaps to the next member above it
    - _Requirements: 12.2, 12.9_
  - [x] 9.2 Write property test for stepper membership
    - **Property 3: Stepped values stay inside the Step_Set**
    - `src/ui/settings/value-stepper.property.test.ts`; arbitrary sets, starting values (members and between members) and tap counts
    - **Validates: Requirements 12.10, 12.9**
  - [x] 9.3 Write property test for stepper wrap
    - **Property 4: Stepping wraps**
    - Same file; n taps on a set of n members return the start
    - **Validates: Requirements 12.11**
  - [x] 9.4 Implement `step-sets.ts` and Safe_Timing
    - `src/ui/settings/step-sets.ts`: every Step_Set in the design table, with timing limits taken from the ranges `clampTimingConfig` enforces; `isSafeTiming`; the minimum-press set filtered for the current unit; `adjustMinimumPressForUnit` returning the largest safe minimum press after a unit change
    - _Requirements: 13.1, 13.2, 13.3, 13.4, 13.5, 13.6, 13.7, 13.8, 13.9, 13.10_
  - [x] 9.5 Write property test for clamp survival
    - **Property 5: Timing Step_Set values survive clamping**
    - `src/ui/settings/step-sets.property.test.ts`
    - **Validates: Requirements 13.9**
  - [x] 9.6 Write property test for safe timing
    - **Property 6: Produced timing is always safe**
    - Same file; arbitrary sequences of stepping any timing row and confirming unit changes through the step-set functions
    - **Validates: Requirements 13.11, 13.10**
  - [x]* 9.7 Write example tests for step sets
    - Unit set starts at 1200 ms and ends at 60 ms; word pause ends with Off; range text such as "4 to 20 units"
    - _Requirements: 13.1, 13.4, 12.6_

- [x] 10. Build the pulse limiter and Haptics
  - [x] 10.1 Implement `pulse-limiter.ts`
    - Pure function in `src/input/pulse-limiter.ts`: allow a request unless three pulses started in the previous 1000 ms
    - _Requirements: 18.6_
  - [x] 10.2 Write property test for the pulse rate
    - **Property 10: Pulse limiter never exceeds three per second**
    - `src/input/pulse-limiter.property.test.ts`; arbitrary non-decreasing timestamps; check every 1000 ms window
    - **Validates: Requirements 18.9, 18.6**
  - [x] 10.3 Implement `haptics.ts`
    - `src/input/haptics.ts`: `VibrationApi`, `Haptics` (`pressPulse` 10 ms, `letterPulse` 30 ms, `setEnabled`, `setAlarmActive`), a browser `VibrationApi` adapter and an `isVibrationSupported` check; timestamps come in as parameters from the injected Clock
    - _Requirements: 18.4, 18.5, 18.7, 18.8, 18.10_
  - [x] 10.4 Write property test for suppressed pulses
    - **Property 11: No haptic pulse while suppressed**
    - Same file as 10.2; arbitrary request sequences with vibration off or alarm active reach a fake `VibrationApi` zero times
    - **Validates: Requirements 18.7, 18.8**
  - [x]* 10.5 Write example tests for Haptics
    - `vibrate(10)` on press, `vibrate(30)` on letter, a fourth pulse within one second dropped
    - _Requirements: 18.4, 18.5, 18.6_

- [x] 11. Build the lesson data and Lesson_Engine
  - [x] 11.1 Add `src/data/lessons.ts`
    - The six lessons with letters and practice words from the design table; Lesson 1's `et` marked as a drilling pair; export from `src/data/index.ts`
    - _Requirements: 26.1, 26.2, 26.3_
  - [x]* 11.2 Write example tests for lesson data
    - Every practice word (except the marked pair) is in the bundled word list and uses only letters taught so far
    - _Requirements: 26.3_
  - [x] 11.3 Implement `src/engine/lesson-engine.ts`
    - Pure reducer over `LessonState` and `LessonEvent` from the design, with a pure `buildTargets(letters, words)`; no React, DOM, storage, clock or randomness; total over any event; `back` always emits a leave-or-save effect; restart of a finished lesson resets the position to 0; export from `src/engine/index.ts`
    - The engine imports nothing from `src/data`; the lesson definition is passed in
    - _Requirements: 27.1, 27.2, 27.4, 26.6, 26.7, 26.8, 26.11_
  - [x] 11.4 Write property test for lesson advancement
    - **Property 7: Lesson engine advances exactly on the target letter**
    - `src/engine/lesson-engine.property.test.ts`
    - **Validates: Requirements 27.2, 27.4**
  - [x] 11.5 Write property test for the way back
    - **Property 8: Lesson engine always offers a way back**
    - Same file; arbitrary event sequences from initial Guide and Lesson states
    - **Validates: Requirements 27.3**
  - [x] 11.6 Write property test for target letters
    - **Property 9: Target letters are the lesson letters then the practice words**
    - Same file. If the layering test forbids an engine test importing `src/data`, put it in `src/data/lessons.property.test.ts` and record the move in the build log
    - **Validates: Requirements 27.5**
  - [x]* 11.7 Write example tests for the lesson engine
    - Wrong letter keeps position and emits relight; finishing marks finished; resume from a saved position
    - _Requirements: 26.6, 26.7, 26.8, 26.11_

- [x] 12. Build the welcome-choice and learn-progress stores
  - [x] 12.1 Implement `src/state/welcome-choice-store.ts`
    - Versioned value under `sounder:v1:welcome` with a migration function, following `offline-note-store.ts`; malformed reads as no choice; `clear()` for Reset everything; export from `src/state/index.ts`
    - _Requirements: 23.11_
  - [x] 12.2 Write property test for welcome-choice reads
    - **Property 14: Welcome_Choice reads total**
    - `src/state/welcome-choice.property.test.ts`
    - **Validates: Requirements 23.11**
  - [x] 12.3 Implement `src/state/learn-progress-store.ts`
    - Versioned value under `sounder:v1:learn` with a migration function; empty default; drop unknown lessons and out-of-range positions; never throw; write failure keeps memory and reports `"memory-only"`; `reset()` for Reset everything; export from `src/state/index.ts`
    - _Requirements: 28.1, 28.2, 28.3, 28.4, 28.5_
  - [x] 12.4 Write property test for progress validity
    - **Property 12: Learn_Progress is always valid**
    - `src/state/learn-progress.property.test.ts`
    - **Validates: Requirements 28.5, 28.3**
  - [x] 12.5 Write property test for progress round trip
    - **Property 13: Learn_Progress round trip**
    - Same file
    - **Validates: Requirements 28.6**
  - [x]* 12.6 Write example tests for both stores
    - Write failure, unknown lesson dropped, version mismatch handled
    - _Requirements: 23.11, 28.3, 28.4_

- [x] 13. Extend the Session with timing settings
  - [x] 13.1 Add the timing methods to `src/compose/session.ts`
    - `setTimingConfig`, `resetAdaptiveAll`, `clearAdaptiveAll`, `snapshotAdaptive`, `restoreAdaptive`, as in the design; with adaptive off the adaptive state stays empty for every source
    - _Requirements: 10.6, 10.7, 14.9, 16.6, 16.7_
  - [x]* 13.2 Write example tests for the Session timing methods
    - Unit change resets every source; snapshot and restore return the previous state; adaptive off gives Effective_Timing equal to the configuration
    - _Requirements: 10.6, 10.7, 14.9, 16.7_

- [x] 14. Checkpoint: pure modules
  - Run `npm run check`. Ensure all tests pass, ask the user if questions arise.

### Settings and learn: services, controllers and screens

- [x] 15. Apply settings across the app
  - [x] 15.1 Add voice settings and volume to the speech services
    - Speaker uses voice, rate and pitch for the next utterance; Sound_Service applies volume to sidetone, sounder clicks and cues, keeps the alarm at full gain, and can play a sample of a Sound_Mode's down and up sound
    - _Requirements: 10.8, 10.9, 18.3_
  - [x]* 15.2 Write example tests for the speech changes
    - _Requirements: 10.8, 10.9_
  - [x] 15.3 Add `applySettings` and startup application in `src/app`
    - In `src/app/services.ts`, read stored Settings once and apply them to the Switch_Hub (`setEnabledSources`, `setSwitchingMode`, `setKeyboardConfig`), Session, Speaker, Sound_Service and Haptics before the first screen accepts a press; subscribe to the store for later changes
    - Add a pure `resolveTheme(setting, prefersMore, prefersLight)` and `resolveReducedMotion(setting, prefersReduce)`; the App applies the theme class and text-scale custom property on the document root in a layout effect, and passes reduced motion down; change `useReducedMotion` to use the resolved value
    - _Requirements: 10.2, 10.3, 10.4, 10.5, 10.10_
  - [x]* 15.4 Write example tests for settings application
    - Theme resolution order, reduced motion resolution, stored Settings applied before the first press
    - _Requirements: 10.3, 10.4, 10.10_

- [x] 16. Add More to the Action_Menu and route the new screens
  - [x] 16.1 Add the More_Item and More_List
    - Register More at order 850 in the Menu_Item_Registry; choosing it shows Settings, Learn, About, Back with Settings highlighted; Back or long hold returns to the top list with More highlighted; choosing an entry closes the menu, plays "item chosen" and requests the screen
    - _Requirements: 8.1, 8.2, 8.3, 8.4_
  - [x] 16.2 Route `settings`, `learn` and `about` in `App.tsx`
    - Replace the placeholder branches; keep Message, Conversation_Log and Session timing when returning to Compose; each new screen ignores an up whose down it did not see
    - _Requirements: 8.5, 8.6_
  - [x]* 16.3 Write example tests for the menu and routing
    - _Requirements: 8.1, 8.2, 8.4, 8.6_

- [x] 17. Build the settings navigation reducer
  - [x] 17.1 Implement groups, rows, Option_Lists, Number_Editor and Confirmation_Step in `src/ui/settings/settings-nav.ts`
    - Views, `navReduce` and items/title helpers modelled on `phrases-nav`; row lists for Input, Timing, Voice, Sound, Display and Data with value labels ("5 wpm · 240 ms", units and ms, Off, "(system)"); Unavailable_Items with reasons; Back last in every list; Cancel first in every Confirmation_Step; indices clamped with `updateListLength`
    - _Requirements: 11.1–11.10, 12.1–12.4, 15.1, 15.2, 15.3, 15.7, 16.1–16.4, 17.1, 17.2, 17.5, 18.1, 18.2, 19.1, 19.2, 19.4, 19.7, 20.1, 20.2, 20.5, 20.8, 20.9_
  - [x] 17.2 Add Key_Capture, Switch_Check and Timing_Check views to `settings-nav.ts`
    - The source that delivered the choosing press cannot be turned off (Unavailable_Item with the stated reason); Key_Capture refuses Tab, Escape, Enter and the other switch's key with one-line reasons; Switch_Check proof presses for one-switch, new key and two-switch; long hold from the current configuration cancels; Timing_Check with "Keep new timing" first; no timers
    - _Requirements: 14.1–14.10, 15.4, 15.5, 15.6_
  - [x]* 17.3 Write example tests for settings-nav
    - Every gesture from every view gives the right view and effects, including the checks and refusals
    - _Requirements: 11, 12, 14, 15, 20_

- [x] 18. Build the settings controller
  - [x] 18.1 Implement `src/ui/settings/settings-controller.ts`
    - Modelled on `phrases-controller`: subscribe to the hub, classify with `scanGesture` and the Session's effective timing (the editor's opening timing while the Number_Editor is open, the new timing in a Timing_Check), leave adaptive state unchanged, drive `settings-nav`, apply effects (store writes, Safe_Timing adjustment and announcement, cues, sample sounds, Test voice without touching the log, Session resets and snapshots, dual hub configuration during a Switch_Check, a one-shot key listener for Key_Capture, Data actions through injected callbacks), announce through the live region, publish an immutable snapshot including the persistence warning and pending Timing_Preview values; frames only while the switch is down; no timer moves the highlight
    - _Requirements: 9.8, 11.11, 11.12, 11.13, 11.14, 12.5, 12.8, 13.10, 14.3, 14.7, 16.5, 16.6, 17.3, 17.4, 18.3, 20.3, 20.4, 20.6, 20.7, 20.8_
  - [x]* 18.2 Write example tests for the settings controller with fakes
    - _Requirements: 11.13, 12.5, 14.3, 14.9, 17.4, 20.3, 20.4, 20.7_

- [x] 19. Build the Settings_Screen
  - [x] 19.1 Build Swatch, Value_Ruler and Timing_Preview components
    - `Swatch` reads each theme's background, text, brass and signal token values (the one static `--signal` use); `ValueRuler` with one tick per value or one per ten with longer tenth ticks above 30 values, brass marker, labelled ends, stepped marker under Reduced_Motion; `TimingPreview` reuses the Hold_Meter zone bar at the pending value
    - _Requirements: 19.3, 21.3, 21.8, 16.5_
  - [x] 19.2 Build `SettingsScreen.tsx` and its row views
    - Header "Settings" with the group as subtitle, labels in Atkinson Hyperlegible and values in IBM Plex Mono, Number_Editor with label, large pending value, range text and ruler, text size sample "Sample: I would like some water.", the timing line above Timing rows, the no-voices and cannot-save lines, Brass_Key and Hold_Meter at the bottom with zones "Next/Choose/Back" or "Step/Confirm/Cancel", highlighted item scrolled fully into view, colour tokens only, no `input`, `select`, `textarea` or range control; export from `src/ui/settings/index.ts` and render it in the App
    - _Requirements: 12.6, 12.7, 16.2, 17.5, 19.5, 21.1, 21.2, 21.4, 21.5, 21.6, 21.7, 30.1, 30.3, 30.4, 30.5, 30.8_
  - [x]* 19.3 Write component tests for the Settings_Screen
    - Renders the snapshot and forwards presses only; no form controls
    - _Requirements: 21.4, 30.7_

- [x] 20. Build the About_Screen
  - [x] 20.1 Add About content and build-time version and licence
    - Section content in a plain TypeScript module; version and licence from `package.json` through a Vite `define` (with its type declaration); credits for every font and data file listed in `NOTICE.md`, bundled at build time with no runtime fetch; a scan controller over Story, Timeline, Not a medical device, Privacy, Licence and credits, Version, Back
    - _Requirements: 22.2, 22.3, 22.4, 22.5, 22.6, 22.7, 22.8, 35.3_
  - [x] 20.2 Build `AboutScreen.tsx` and route it
    - Title "About Sounder" in Fraunces, body in Atkinson Hyperlegible, Timeline as a thin rule with three captioned marks, each section brought fully into view and its heading announced, hold or long hold returns to Compose, Brass_Key and Hold_Meter at the bottom
    - _Requirements: 22.1, 22.9, 22.10, 22.11, 22.12_
  - [x]* 20.3 Write example tests for About
    - _Requirements: 22.6, 22.8, 22.10_

- [x] 21. Build Welcome_Choices
  - [x] 21.1 Add the Welcome_Choices controller and App flow
    - The first press records the Active_Source and starts audio; on its release show Welcome_Choices with Start talking highlighted when no choice is stored, otherwise Compose; Start talking and Learn Morse first store the choice and open Compose or the Guide; Back or long hold returns to the Welcome_Screen, which keeps its content
    - _Requirements: 23.1, 23.2, 23.3, 23.4, 23.7, 23.8, 23.9_
  - [x] 21.2 Build `WelcomeChoices.tsx`
    - Two large separated cards with their lines, Back, "Using: <source>", Scan_Highlight, Brass_Key and Hold_Meter
    - _Requirements: 23.5, 23.6, 23.10_
  - [x]* 21.3 Write example tests for Welcome_Choices
    - _Requirements: 23.3, 23.4, 23.9_

- [x] 22. Build the Guide, Lesson_List and Lessons
  - [x] 22.1 Implement `guide-steps.ts` and `learn-controller.ts` in `src/ui/learn`
    - Guide steps in order (dot, dash, E, T, H then I, hear "Hi"); the controller owns the view union (`lesson-list`, `guide`, `lesson`), runs `keyerReduce` with the session timing, restarts the keyer at each step, maps `element` outputs for the dot and dash steps, `character` to letter or wrong, `cmd:alarm` to the alarm channel, other commands and `rejected` to wrong, `long-hold` to back; ignores word pauses in Lessons; saves Learn_Progress on each advance and on back; speaks "Hi" at the end of the Guide; tracks where the Guide was opened from; announces instructions, "<letter>: <code in words>" and "Lesson <n> done"; requests a letter pulse from Haptics on each Committed_Letter; Lesson_List highlights the first unfinished Lesson or First minute
    - _Requirements: 24.1, 24.4–24.13, 24.15, 24.16, 25.1, 25.4, 25.5, 25.6, 26.2, 26.6–26.14, 28.4_
  - [x]* 22.2 Write example tests for the learn controller
    - Wrong letter guidance text, SOS raises the alarm, resume position, finishing returns to the list with the card highlighted
    - _Requirements: 24.8, 24.16, 25.4, 26.8, 26.10, 26.13_
  - [x] 22.3 Build `LearnScreen.tsx` with Lesson_List, Guide and Lesson views
    - Header "Learn"; Lesson_Cards with number, letters in IBM Plex Mono, "3 of 6" progress, brass Stamp with "Done"; Target_Letter in IBM Plex Mono capitals at 96 px or more with code drawn as circles and bars (MorseMarks); Morse_Tree with the Target_Path lit; practice word with keyed letters marked in text; instruction at 28 px or more scaled by text size; Hold_Meter zones "Dot/Dash/Back"; `--signal` only for the lit path, meter fill and current element; no transitions under Reduced_Motion; the cannot-save line; end-of-Guide list Start talking, Lessons, Close
    - _Requirements: 24.2, 24.3, 24.6, 24.10, 24.14, 25.2, 25.3, 25.7, 26.4, 26.5, 29.1–29.5, 30.1–30.5, 30.8_
  - [x] 22.4 Route the learn screen in the App
    - Guide opened from Welcome_Choices returns to Compose on Close or long hold; from the Lesson_List it returns there; Start talking and Lessons at the end route correctly
    - _Requirements: 24.11, 24.12, 24.13_
  - [x]* 22.5 Write component tests for the learn views
    - _Requirements: 25.2, 25.3, 29.1, 29.2_

- [x] 23. Wire shared behaviour into existing screens
  - [x] 23.1 Wire Haptics into every screen
    - Create Haptics in `services.ts`; a press pulse on every switch down through the hub; a letter pulse from the Compose controller on each Committed_Letter; `setAlarmActive` from the Alarm_Controller; `setEnabled` from the vibration setting
    - _Requirements: 18.4, 18.5, 18.7, 18.8_
  - [x] 23.2 Apply text size and reduced motion to Compose and Phrases
    - Compose message and log and Phrases text use the text-scale custom property; screens read the resolved reduced motion setting rather than the media query
    - _Requirements: 19.6, 10.4_
  - [x]* 23.3 Write example tests for the shared wiring
    - _Requirements: 18.7, 19.6_

- [x] 24. Checkpoint: screens wired
  - Run `npm run check` and `npm run build`; confirm the initial JavaScript stays under 200 kB gzipped and no runtime dependency was added. Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 35.3, 35.4_

### Settings and learn: end-to-end, screenshots and docs

- [x] 25. Write Space-only end-to-end and accessibility tests
  - [x] 25.1 Write `tests/e2e/settings-theme.spec.ts`
    - Space keydown and keyup only with the Fake_Clock: open Settings through More, set Theme to High contrast, check the class, reload, check it again
    - _Requirements: 32.1, 32.2_
  - [x] 25.2 Write `tests/e2e/learn-guide.spec.ts`
    - From Welcome_Choices complete the Guide to "You said Hi." and check "Hi" through the fake `speechSynthesis`
    - _Requirements: 32.1, 32.3_
  - [x] 25.3 Write `tests/e2e/about.spec.ts`
    - Open About from the More_List and check the disclaimer and version
    - _Requirements: 32.1, 32.4_
  - [x] 25.4 Write `tests/e2e/settings-learn-a11y.spec.ts`
    - axe with the colour-contrast rule on Settings, About, Welcome_Choices and a Lesson in Telegraph, High contrast and Paper; no violations
    - _Requirements: 30.2, 32.5_

- [x] 26. Capture screenshots and review the design
  - [x] 26.1 Extend `tests/e2e/screenshots.spec.ts`
    - Every state in Requirement 33.1, reached with Space only, in all three themes at 360x640, 390x844 and 1280x800, saved to `docs/screenshots/`
    - _Requirements: 33.1, 33.2_
  - [x] 26.2 Run the Playwright MCP screenshot-and-critique loop
    - With the Playwright MCP tools, open each new screen and state in all three themes at the three viewports; critique each against `.kiro/steering/design-language.md` (alignment, spacing rhythm, type hierarchy, contrast, one focal point, nothing cramped or empty, no truncation); fix what is off in code; re-capture until clean; record findings and fixes in the build log
    - _Requirements: 30.5, 33.3_

- [x] 27. Update the README
  - Describe Settings, About, Welcome_Choices, the Guide and the Lessons, and how each is reached with the switch; describe only features that exist; keep commands and structure current
  - _Requirements: 34.1, 34.2_

- [x] 28. Final checkpoint
  - Run `npm run check` (with `format:check`) and `npm run test:e2e`; both must pass. Confirm every existing test is kept or changed only where this spec changes its behaviour, with the change recorded in the build log. Write a short summary in the build log row with unit, property and e2e test counts and any uncertainties. Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 35.1, 35.2, 35.5_

## Notes

- Tasks marked `*` are supplementary example or component tests and may be skipped for speed. Property tests (Requirement 31) and end-to-end tests (Requirement 32) are required.
- Each property test is a single fast-check test with at least 100 runs and a comment `Feature: settings-and-learn, Property N: <title>`.
- The `build-log` hook appends a row after each task, so build log writes do not constrain the dependency graph. Tasks that touch the same source file are placed in different waves.
- Requirement 3.8 (code follows the Code style section) and Requirement 7.1 (build log rows) apply to every task.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2"] },
    { "id": 2, "tasks": ["1.3"] },
    { "id": 3, "tasks": ["2", "3", "4", "6"] },
    { "id": 4, "tasks": ["5"] },
    { "id": 5, "tasks": ["7"] },
    { "id": 6, "tasks": ["8.1", "9.1", "10.1", "11.1", "13.1"] },
    { "id": 7, "tasks": ["8.2", "9.2", "9.4", "10.2", "10.3", "11.2", "11.3", "12.1", "13.2"] },
    { "id": 8, "tasks": ["8.3", "9.3", "9.5", "10.4", "11.4", "12.2"] },
    { "id": 9, "tasks": ["8.4", "9.6", "10.5", "11.5", "12.3"] },
    { "id": 10, "tasks": ["9.7", "11.6", "12.4"] },
    { "id": 11, "tasks": ["11.7", "12.5"] },
    { "id": 12, "tasks": ["12.6"] },
    { "id": 13, "tasks": ["14"] },
    { "id": 14, "tasks": ["15.1", "16.1", "17.1"] },
    { "id": 15, "tasks": ["15.2", "15.3", "17.2"] },
    { "id": 16, "tasks": ["15.4", "16.2", "17.3", "18.1"] },
    { "id": 17, "tasks": ["16.3", "18.2", "19.1", "20.1", "21.1", "22.1"] },
    { "id": 18, "tasks": ["19.2", "22.2", "22.3"] },
    { "id": 19, "tasks": ["19.3", "20.2"] },
    { "id": 20, "tasks": ["20.3", "21.2"] },
    { "id": 21, "tasks": ["21.3", "22.4"] },
    { "id": 22, "tasks": ["22.5", "23.1"] },
    { "id": 23, "tasks": ["23.2"] },
    { "id": 24, "tasks": ["23.3"] },
    { "id": 25, "tasks": ["24"] },
    { "id": 26, "tasks": ["25.1", "25.2", "25.3", "25.4", "26.1"] },
    { "id": 27, "tasks": ["26.2"] },
    { "id": 28, "tasks": ["27"] },
    { "id": 29, "tasks": ["28"] }
  ]
}
```
