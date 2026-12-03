# Implementation Plan: Phrases and Alarm

## Overview

The plan builds the feature bottom-up along the layering in `structure.md`: the pure state and engine modules with their properties first (Phrase_Ops, parser, Phrases_Store, Alarm_Machine), then the speech layer (alarm sound), then the compose layer (Session, `log-phrase`), then the UI (shared switch-screen parts, menu items, the phrases navigator, controller and screen, the alarm controller and overlay), then the App shell, then the end-to-end tests. Checkpoints sit between the layers. All code is TypeScript, as in design.md.

### Rules for every task

- **Prerequisites first.** Task 0 must be finished, and `npm run check` must pass, before task 1 starts.
- **Tick and log.** When a task or sub-task is done, tick it in this file and append one row to `docs/build-log.md` with `fs_append`, in the existing `| date | task | built | notes |` format. Record anything surprising, including every property counter-example.
- **Tests are findings.** Do not weaken, skip or delete a test, and do not loosen a property, to make a task pass. Fix the code or raise the conflict. Keep each shrunk counter-example as a named example test next to its property.
- **Test files.** Property tests are `*.property.test.ts` next to the code, using fast-check with at least 100 runs and the tag comment `// Feature: phrases-and-alarm, Property N: <title>`. Example tests are `*.test.ts` (or `*.test.tsx`) next to the code. End-to-end tests live in `tests/e2e/` and use only Space keydown and keyup, the controlled clock from `openApp`, the fake speech from `installFakeSpeech` and the `PRESS` timings. No `SAFE_PAUSE`.
- **Files.** Create and edit files with the file tools (`fs_write`, `str_replace`, `fs_append`), never with shell redirection.
- **Scope.** Ignore the `sounder-kickoff` folder. Do not create a git commit.

## Tasks

- [x] 0. Prerequisites from earlier specs and two test fixes
  - [x] 0.1 Finish the morse-engine follow-up
    - Complete tasks 23 to 26 in `.kiro/specs/morse-engine/tasks.md` (Farnsworth pause floor, end-to-end helpers without `SAFE_PAUSE`, checkpoint, build log), following that file. Do not copy its steps here
    - Append the build-log row for 0.1
    - _Requirements: 24.6_

  - [x] 0.2 Finish the suggestions-and-shorthand follow-up
    - Complete tasks 22 to 25 in `.kiro/specs/suggestions-and-shorthand/tasks.md` (finished-word suggestions, care vocabulary, the operator's own words, checkpoint), following that file
    - Append the build-log row for 0.2
    - _Requirements: 1.3_

  - [x] 0.3 Finish the compose-screen follow-up
    - Complete tasks 14 and 15 in `.kiro/specs/compose-screen/tasks.md` (pronoun I and its checkpoint), following that file
    - Append the build-log row for 0.3

  - [x] 0.4 Pause the e2e clock relative to the page's current fake time
    - In `openApp` in `tests/e2e/helpers/switch.ts`, replace `page.clock.pauseAt(1000)` with: read `Date.now()` inside the page with `page.evaluate`, then `pauseAt` a little after that value (for example + 50 ms), so the pause never lands in the past whatever time the page has reached while loading
    - Leave every other helper unchanged. Run the existing e2e specs that use `openApp` to confirm they still pass
    - Append the build-log row for 0.4
    - _Requirements: 24.6_

  - [x] 0.5 Give the exhaustive tree-layout test a 30 s timeout
    - In `src/ui/compose/tree-layout.test.ts`, pass a timeout of 30,000 ms to the test "never overlaps or leaves the bounds for any width from 320 to 1440 px". Do not change the widths, sequences or assertions it checks
    - Append the build-log row for 0.5

  - [x] 0.6 Checkpoint: prerequisites
    - Run `npm run check` until it passes, fixing code rather than tests. Task 1 does not start until it passes
    - Ensure all tests pass, ask the user if questions arise. Append the build-log row for 0.6

- [x] 1. Phrase data and Phrase_Ops (`src/data`, `src/state`)
  - [x] 1.1 Add the default phrases
    - New `src/data/default-phrases.ts` exporting `DEFAULT_PHRASES` with the nine phrases in the order of the Glossary; export it from `src/data/index.ts`
    - Our own strings, so `NOTICE.md` does not change
    - Append the build-log row for 1.1
    - _Requirements: 10.2, 12.3_

  - [x] 1.2 Implement the Phrase_Ops and parser in `src/state/phrases.ts`
    - Constants `PHRASE_MAX_LENGTH`, `PHRASE_LIST_MAX`, `PHRASES_KEY`, `PHRASES_VERSION`; types `PhraseList`, `AddRejection`, `AddResult`, `PhrasesData`
    - `normalisePhrase`, `phraseKey`, `addRejection` (order empty, duplicate, too-long, full), `addPhrase`, `movePhraseUp`, `deletePhrase`, `restoreDefaultPhrases`, `serialisePhrases`, `parsePhrases`, `migratePhrases`, as in design Component 4
    - Pure: no React, DOM, storage, clock or randomness. 0-based indices. Functions that do not change the list return the same array object
    - Append the build-log row for 1.2
    - _Requirements: 6.1, 6.4, 6.5, 6.6, 6.7, 6.8, 8.1, 9.2, 10.2, 11.1, 11.2, 11.3, 11.4, 11.5, 12.4, 12.5, 12.6_

  - [x] 1.3 Write example tests for the Phrase_Ops
    - New `src/state/phrases.test.ts`: the default list; normalising "  I  am   thirsty " to "I am thirsty"; each rejection reason with a minimal case; "yes" rejected as a duplicate of "Yes"; a 121-character text rejected; a 30-phrase list rejected as full; the reason order when several apply; move up and delete at index 0, inside, at the end and outside the list; `parsePhrases` of `undefined`, `{ phrases: [] }`, `{ phrases: "x" }` and a mixed array
    - Append the build-log row for 1.3
    - _Requirements: 6.4, 6.5, 6.6, 6.7, 6.8, 11.3, 11.4, 11.5, 12.4, 12.5, 12.6_

  - [x] 1.4 Write property test for list validity
    - **Property 1: Phrase lists stay valid under any operations** (covers: moves and any other operation never create duplicates)
    - **Validates: Requirements 11.1, 11.6, 11.10**
    - New `src/state/phrases.property.test.ts`. Generators as in the design's Testing Strategy (defaults, case variants, padded text, 100 to 140 characters, unicode; lists of length 0, 1, 29 and 30)
    - Append the build-log row for 1.4

  - [x] 1.5 Write property test for length changes
    - **Property 2: Only accepted adds and valid deletes change the length**
    - **Validates: Requirements 11.4, 11.5, 11.8**
    - In `src/state/phrases.property.test.ts`
    - Append the build-log row for 1.5

  - [x] 1.6 Write property test for add
    - **Property 3: Add appends the normalised text or gives the first reason**
    - **Validates: Requirements 6.1, 6.4, 6.5, 6.6, 6.7, 6.8, 11.2, 11.3**
    - In `src/state/phrases.property.test.ts`, with an independent oracle written in the test
    - Append the build-log row for 1.6

  - [x] 1.7 Write property test for move up
    - **Property 4: Move up is an adjacent swap**
    - **Validates: Requirements 8.1, 11.7**
    - In `src/state/phrases.property.test.ts`
    - Append the build-log row for 1.7

  - [x] 1.8 Write property test for delete
    - **Property 5: Delete removes one entry and keeps the order**
    - **Validates: Requirements 9.2**
    - In `src/state/phrases.property.test.ts`
    - Append the build-log row for 1.8

  - [x] 1.9 Write property test for the parser
    - **Property 7: Parsing any stored value is total and keeps the valid entries**
    - **Validates: Requirements 12.4, 12.5, 12.6, 12.10**
    - New `src/state/phrases-persist.property.test.ts`, with an oracle written in the test and `fc.jsonValue()` mixed with crafted `phrases` arrays
    - Append the build-log row for 1.9

  - [x] 1.10 Write property test for the persistence round trip
    - **Property 8: Persistence round trip**
    - **Validates: Requirements 12.9**
    - In `src/state/phrases-persist.property.test.ts`
    - Append the build-log row for 1.10

- [x] 2. Phrases_Store (`src/state/phrases-store.ts`)
  - [x] 2.1 Implement the Phrases_Store
    - `createPhrasesStore(storage?)` with Zustand vanilla `persist` under `PHRASES_KEY`, version `PHRASES_VERSION`, `partialize`, `migrate` and `merge` as in design Component 5. Check the current Zustand `persist` documentation through the docs MCP server before writing it
    - `guardedStorage`: freezes on a newer stored version (returns `null`, never writes), returns `null` when `getItem` throws, and records `writeFailed` when `setItem` throws
    - `getPhrases`, `add`, `moveUp`, `remove`, `restoreDefaults`, `persistence`, `subscribe`; `setState` only when the list object changes; listeners notified when `persistence()` changes
    - Export the store and the Phrase_Ops from `src/state/index.ts`. Import nothing from `src/ui`
    - Append the build-log row for 2.1
    - _Requirements: 6.1, 8.1, 9.2, 10.2, 12.1, 12.2, 12.3, 12.4, 12.7, 12.8, 12.11_

  - [x] 2.2 Write example tests for the Phrases_Store
    - New `src/state/phrases-store.test.ts` with an in-memory `Storage`: writes to `sounder:v1:phrases` with version 1; absent gives defaults; `[]` gives an empty list; a stored list with bad entries is repaired; a newer version gives defaults, reports `memory-only`, and leaves the stored string unchanged after a change; a throwing storage (reuse `src/state/test-helpers.ts` if it has one) keeps the list in memory and reports `memory-only`; `null` storage reports `memory-only`
    - Append the build-log row for 2.2
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.6, 12.7, 12.8_

  - [x] 2.3 Write property test for restore defaults
    - **Property 6: Restore defaults gives the default list**
    - **Validates: Requirements 10.2, 11.9**
    - In `src/state/phrases.property.test.ts`: for any valid list, `restoreDefaultPhrases()` equals `DEFAULT_PHRASES`, and a store seeded with that list reports `DEFAULT_PHRASES` after `restoreDefaults()`
    - Append the build-log row for 2.3

- [x] 3. Alarm_Machine (`src/engine/alarm-machine.ts`)
  - [x] 3.1 Implement the Alarm_Machine
    - Types `AlarmPress`, `AlarmState`, `AlarmEvent`, `AlarmOutput`, `AlarmResult`; `initialAlarmState`, `alarmReduce` and `alarmHoldElapsed`, following the transition table in design Component 6 row by row
    - Total: any event in any state returns a valid state. A press is live only when `longHoldMs` is finite and positive. No timing value of its own, no clock, timer or randomness
    - Export the new names from `src/engine/index.ts`; change nothing else in the engine
    - Append the build-log row for 3.1
    - _Requirements: 13.7, 17.2, 17.3, 17.4, 17.5, 17.9, 17.12, 18.1, 18.3, 19.6, 22.1, 22.2, 22.3, 22.4, 22.5, 23.7_

  - [x] 3.2 Write example tests for the Alarm_Machine
    - New `src/engine/alarm-machine.test.ts` with these cases: raise then a press held to the long hold at a tick stops with `stopped(long-hold)`; taps and holds shorter than the long hold leave it active; a pre-alarm press held to 3 × the long hold does not stop it and its up is consumed; the up after a stopping long hold is consumed with `up-consumed` and the next down in idle is not consumed; a release past the long hold with no tick stops it and is consumed; a second raise while active gives no output; stop-button with no press goes idle and with a press goes draining; cancel-press during a hold leaves it active and the later up does nothing; every event while idle gives no output
    - Append the build-log row for 3.2
    - _Requirements: 13.7, 17.2, 17.3, 17.4, 17.5, 17.12, 18.1, 18.3, 22.3, 24.3_

  - [x] 3.3 Write property test for totality
    - **Property 17: The Alarm_Machine is total**
    - **Validates: Requirements 22.1, 22.2**
    - New `src/engine/alarm-machine.property.test.ts`, with event sequences and `longHoldMs` generators as in the design's Testing Strategy (including 0, −1, NaN and Infinity)
    - Append the build-log row for 3.3

  - [x] 3.4 Write property test for routing
    - **Property 18: Idle passes switch events through, and nothing else does**
    - **Validates: Requirements 17.1, 22.3**
    - In `src/engine/alarm-machine.property.test.ts`
    - Append the build-log row for 3.4

  - [x] 3.5 Write property test for output alternation
    - **Property 19: Raise and stop outputs alternate**
    - **Validates: Requirements 13.7, 22.4**
    - In `src/engine/alarm-machine.property.test.ts`
    - Append the build-log row for 3.5

  - [x] 3.6 Write property test for what stops the Alarm
    - **Property 20: Only a long hold begun during the Alarm stops it from the switch**
    - **Validates: Requirements 17.2, 17.3, 17.4, 17.9, 17.12, 19.6**
    - In `src/engine/alarm-machine.property.test.ts`, with a reference model written in the test
    - Append the build-log row for 3.6

  - [x] 3.7 Write property test for the swallowed release
    - **Property 21: The release of a stopping press is swallowed**
    - **Validates: Requirements 17.5, 18.3**
    - In `src/engine/alarm-machine.property.test.ts`
    - Append the build-log row for 3.7

- [x] 4. Checkpoint: pure modules
  - Run `npm run check`. Fix code, not tests
  - Ensure all tests pass, ask the user if questions arise. Append the build-log row for 4

- [x] 5. Alarm sound (`src/speech`)
  - [x] 5.1 Render one alarm cycle
    - New `src/speech/alarm-sound.ts` with the constants of design Component 7 and the pure `renderAlarmCycle(sampleRate)`: 500 ms of 960 Hz then 500 ms of 720 Hz sine, with a 6 ms linear fade at the start and end of each tone
    - Append the build-log row for 5.1
    - _Requirements: 15.2, 15.4_

  - [x] 5.2 Write property test for the alarm cycle
    - **Property 23: One alarm cycle has the declared shape**
    - **Validates: Requirements 15.2, 15.4**
    - New `src/speech/alarm-sound.property.test.ts`, sample rates 8,000 to 96,000 Hz
    - Append the build-log row for 5.2

  - [x] 5.3 Add the alarm to the Sound_Service
    - `src/speech/types.ts`: optional `sampleRate`, `createBuffer`, `createBufferSource` and `addEventListener` on `AudioContextLike`; `AudioBufferLike`, `BufferSourceLike`, `AlarmSoundStatus`; `startAlarm`, `stopAlarm`, `alarmStatus` and `subscribeAlarmStatus` on `SoundService`. Remove the unused `AudioInterface` stub
    - `src/speech/sound-service.ts`: `startAlarm` stops the sidetone, gets and resumes the context, plays a looping buffer source at gain 1.0 with a 6 ms ramp in, in every Sound_Mode; `stopAlarm` ramps to 0 over 10 ms and stops the source by `currentTime + 0.02`; while the alarm is on, sidetone, sounder clicks and cues return at once; status `unavailable`, `blocked` or `playing`, recomputed on `statechange` and when `resume()` settles; any Web Audio exception gives `unavailable`. No `setTimeout`, `setInterval`, `Date.now()` or `performance.now()`
    - Export the new names from `src/speech/index.ts`
    - Append the build-log row for 5.3
    - _Requirements: 15.1, 15.3, 15.4, 15.5, 15.6, 15.7, 15.8, 15.9, 19.1, 20.1_

  - [x] 5.4 Move and extend the fake Sound_Service
    - Move `createFakeSound()` from `src/ui/compose/test-helpers.ts` to a new `src/speech/test-helpers.ts`, re-exported from the old path so existing tests keep working. It records `startAlarm` and `stopAlarm` calls and offers `setAlarmStatus(status)`
    - Append the build-log row for 5.4
    - _Requirements: 24.4_

  - [x] 5.5 Write Sound_Service alarm tests
    - Extend `src/speech/sound-service.test.ts` with a fake context that has `createBuffer`, `createBufferSource`, a settable `state` and a `statechange` trigger: a looping buffer source; gain ramp from 0 to 1.0 over 6 ms; gain 1.0 in `tone`, `sounder` and `off`; stop ramp ending by 20 ms; sidetone stopped on start; sidetone, clicks and cues silent while the alarm sounds; a second `startAlarm` does nothing; status `unavailable` with no context or no buffer support, `blocked` while suspended, `playing` after `statechange` to running, `null` after stop
    - Append the build-log row for 5.5
    - _Requirements: 15.1, 15.3, 15.4, 15.6, 15.7, 15.9, 19.1, 20.1, 24.4_

- [x] 6. Session and Composer (`src/compose`)
  - [x] 6.1 Add `log-phrase` to the Composer
    - `src/compose/types.ts`: `LogPhrase` input and the `phrase-spoken` event
    - `src/compose/composer.ts`: `log-phrase` appends `{ text: text.trim(), timestamp, spokenAt }`, leaves `message` and `tape` unchanged, returns one `phrase-spoken` event; empty text after trimming changes nothing
    - Add examples to `src/compose/composer.test.ts`
    - Append the build-log row for 6.1
    - _Requirements: 5.2, 5.6, 6.3_

  - [x] 6.2 Write property test for logging a phrase
    - **Property 9: Logging a phrase changes only the log**
    - **Validates: Requirements 5.2, 5.6, 6.3**
    - New `src/compose/composer-phrase.property.test.ts`, reusing the generators in `src/compose/test-helpers.ts`
    - Append the build-log row for 6.2

  - [x] 6.3 Implement the Session
    - New `src/compose/session.ts` with `SourceTiming`, `Session` and `createSession(initial?)` as in design Component 1. Imports only `src/engine`, `src/compose/types` and the type-only `SwitchSource` from `src/input`. Export from `src/compose/index.ts`
    - New `src/compose/session.test.ts`: composer state round trip; `timing` creates defaults on first use and returns the same values after; `setAdaptive` changes `effective`; subscribers notified
    - Append the build-log row for 6.3
    - _Requirements: 2.1, 2.4_

  - [x] 6.4 Move the Compose_Controller onto the Session
    - `src/ui/compose/compose-controller.ts`: `ComposeControllerDeps.session`; read and write the Composer_State and per-source timing through the session; the Keyer, menu and press stay local, so a new controller starts with an initial Keyer, no pending sequence, no armed space and the menu closed; ignore `phrase-spoken` in `handleComposerEvents`
    - `src/app/services.ts`: create one session per page and pass it to the Compose deps, so the change is wired at once
    - Update `createRig` in `src/ui/compose/test-helpers.ts` to build a session. Add to `src/ui/compose/compose-controller.test.ts`: a second controller on the same session sees the same Message, log and adaptive state with an initial Keyer; an unmatched up is ignored. Existing tests keep their expectations
    - Append the build-log row for 6.4
    - _Requirements: 2.1, 2.2, 2.3_

- [x] 7. Checkpoint: speech and compose
  - Run `npm run check` and `npx playwright test tests/e2e/compose-keying.spec.ts tests/e2e/compose-speak.spec.ts`. Fix code, not tests
  - Ensure all tests pass, ask the user if questions arise. Append the build-log row for 7

- [x] 8. Shared switch-screen parts (`src/ui/shared`)
  - [x] 8.1 Move BrassKey, HoldMeter and Header to `src/ui/shared`
    - Move `BrassKey.tsx`, `HoldMeter.tsx`, `hold-meter.ts`, `Header.tsx`, `source-label.ts` and `speed.ts` (with their tests) from `src/ui/compose`. Add the optional `hint`, `zoneNames` and `title` props with the current values as defaults. Update every import in `src/ui/compose`. Compose behaviour and its tests are unchanged
    - Append the build-log row for 8.1
    - _Requirements: 3.1, 3.7, 3.8_

  - [x] 8.2 Add the ScreenHub and the Compose interrupt
    - New `src/ui/shared/screen-hub.ts` with `ComposeHub` (moved, re-exported from `compose-controller.ts`) and `ScreenHub` with `onInterrupt`
    - `src/ui/compose/compose-controller.ts`: `hub` accepts an optional `onInterrupt`; when present, subscribe in `start()`; the handler drops the press, stops the sidetone, resets the Keyer, closes the menu without an announcement, cancels the frame and emits
    - Add to `src/ui/compose/compose-controller.test.ts`: the interrupt drops the press, clears the pending sequence and armed space, and closes the menu; the existing `createFakeHub()` still fits
    - Append the build-log row for 8.2
    - _Requirements: 13.5, 17.1, 19.4_

  - [x] 8.3 Implement `scanGesture`
    - New `src/ui/shared/scan-gesture.ts` as in design Component 12, built on `classifyPress` from the engine
    - Append the build-log row for 8.3
    - _Requirements: 2.4, 4.2, 4.4, 4.5, 4.7_

  - [x] 8.4 Write property test for scan gestures
    - **Property 10: Scan gestures agree with the classifier**
    - **Validates: Requirements 2.4, 4.7**
    - New `src/ui/shared/scan-gesture.property.test.ts`
    - Append the build-log row for 8.4

  - [x] 8.5 Build ScanList and LiveRegion
    - New `src/ui/shared/ScanList.tsx` and `scan-list.css` with `ScanItemView` as in design Component 12: a `listbox` of `option` items with `data-testid="scan-item"` and `data-highlighted`, the Scan_Highlight (4 px `--color-brass` border, `scale(1.02)`, "▶" mark, scale off under reduced motion), a visible "Unavailable: {reason}" line, `scrollIntoView` on highlight change, wrapping phrase text at 28 px or more on phones and 40 px from 1024 px scaled by `--text-scale`. Tokens only
    - New `src/ui/shared/LiveRegion.tsx`: a polite `aria-live` region keyed by the announcement id
    - New `src/ui/shared/ScanList.test.tsx` and `LiveRegion.test.tsx`: exactly one highlighted item; Unavailable text shown; `scrollIntoView` called on change; repeated text announced again with a new id
    - Append the build-log row for 8.5
    - _Requirements: 3.2, 3.3, 3.5, 3.6, 3.10, 6.10_

- [x] 9. Phrases and Alarm in the Action_Menu (`src/ui/compose`)
  - [x] 9.1 Add the menu items and navigation
    - `src/ui/compose/menu-registry.ts`: `navigate` and `raiseAlarm` on `ComposeControllerActions`; `phrasesMenuItems` (order 35) and `alarmMenuItems` (order 900, hint `cmd:alarm`)
    - `src/ui/compose/compose-controller.ts`: `onNavigate(listener)`; `navigate` queues the target and `finishChoice` fires it after the "item chosen" cue and closing the menu; `raiseAlarm` calls the existing alarm listeners
    - Pass `onNavigate` through `ComposeScreen` and its hook. Register both item groups where the registry is built today, so the items show at once. `ActionMenu.tsx` is not changed
    - Append the build-log row for 9.1
    - _Requirements: 1.1, 1.2, 1.4, 13.2, 13.3_

  - [x] 9.2 Write menu and navigation tests
    - Add to `src/ui/compose/compose-controller.test.ts` and `menu-registry` tests: with no suggestions the menu lists Space, Delete, Speak, Phrases, Clear message, Clear learned words, Alarm, Close; choosing Phrases plays "item chosen", closes the menu and fires `onNavigate("phrases")`; choosing Alarm closes the menu and fires the alarm listeners; keyed SOS leaves the Message unchanged and the vocabulary untaught
    - Append the build-log row for 9.2
    - _Requirements: 1.2, 1.3, 13.1, 13.3, 13.4, 13.6_

- [x] 10. Phrases navigator (`src/ui/phrases/phrases-nav.ts`)
  - [x] 10.1 Implement the navigator
    - `PhrasesView`, `NavContext`, `NavEffect`, `NavResult`, `INITIAL_VIEW`, `navItems`, `navTitle`, `navReduce` and `addReasonText` as in design Component 13, with the item lists, titles, Back rules, announcements and the reason texts of Requirements 6.4 to 6.7 and 8.3. Indices clamped with `updateListLength`. Pure
    - Append the build-log row for 10.1
    - _Requirements: 4.1, 4.2, 4.3, 4.5, 4.6, 5.1, 5.3, 6.1, 6.2, 6.4, 6.5, 6.6, 6.7, 6.8, 6.9, 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8, 8.1, 8.2, 8.3, 9.1, 9.3, 9.4, 10.1, 10.3, 10.4_

  - [x] 10.2 Write example tests for the navigator
    - New `src/ui/phrases/phrases-nav.test.ts`: the exact titles and announcement strings ("Added. Hi", "Moved up. 2 of 9", "Deleted. Hi", "Default phrases restored", "Already first."); deleting the last phrase highlights Restore defaults; adding from an empty list
    - Append the build-log row for 10.2
    - _Requirements: 6.2, 8.2, 8.3, 9.3, 10.3_

  - [x] 10.3 Write property test for the highlight
    - **Property 11: The highlight is always valid and wraps**
    - **Validates: Requirements 3.5, 4.2, 4.3, 7.2, 7.7**
    - New `src/ui/phrases/phrases-nav.property.test.ts`
    - Append the build-log row for 10.3

  - [x] 10.4 Write property test for item order
    - **Property 12: Each view lists its items in the declared order**
    - **Validates: Requirements 4.1, 7.1, 7.3, 9.1, 10.1**
    - In `src/ui/phrases/phrases-nav.property.test.ts`
    - Append the build-log row for 10.4

  - [x] 10.5 Write property test for Back
    - **Property 13: Back always leads out, one level at a time**
    - **Validates: Requirements 4.5, 4.6, 7.4, 7.5, 9.4, 10.4**
    - In `src/ui/phrases/phrases-nav.property.test.ts`
    - Append the build-log row for 10.5

  - [x] 10.6 Write property test for speaking
    - **Property 14: Only choosing a phrase in the list view speaks**
    - **Validates: Requirements 5.1, 5.3, 7.8**
    - In `src/ui/phrases/phrases-nav.property.test.ts`
    - Append the build-log row for 10.6

  - [x] 10.7 Write property test for Unavailable_Items
    - **Property 15: Choosing an Unavailable_Item changes nothing**
    - **Validates: Requirements 6.9, 8.3**
    - In `src/ui/phrases/phrases-nav.property.test.ts`
    - Append the build-log row for 10.7

  - [x] 10.8 Write property test for the highlight after a list change
    - **Property 16: The highlight follows a list change**
    - **Validates: Requirements 6.2, 8.2, 9.3, 10.3**
    - In `src/ui/phrases/phrases-nav.property.test.ts`
    - Append the build-log row for 10.8

- [x] 11. Phrases_Controller and Phrases_Screen (`src/ui/phrases`)
  - [x] 11.1 Implement the Phrases_Controller
    - New `src/ui/phrases/phrases-controller.ts` and `usePhrasesController.ts` as in design Component 14: press handling with sidetone and sounder on down and up, frames only while the switch is down, `scanGesture` with the session's effective timing, `navReduce`, and the effects (speak and `log-phrase` through the session, store calls, cues, `onLeave`). Interrupt handler drops the press and keeps the view. Applies `soundMode` and `voiceURI` from settings. No adaptive writes, no vocabulary calls, no timers
    - Append the build-log row for 11.1
    - _Requirements: 2.3, 2.4, 2.5, 4.2, 4.4, 4.5, 4.7, 4.8, 4.9, 4.10, 5.1, 5.2, 5.4, 5.5, 5.6, 5.7, 5.8, 6.1, 6.9, 8.1, 9.2, 10.2, 23.2_

  - [x] 11.2 Write Phrases_Controller tests
    - New `src/ui/phrases/phrases-controller.test.ts` with the fake hub, clock, scheduler, sound and speaker: down gives sidetone, sounder and an emit in the same call; no frame requested while idle; tap, tap, hold speaks "Thank you", logs it with the wall-clock time and never touches the vocabulary; with speech unavailable the phrase is still logged and shown as last said; adaptive state unchanged after many presses; "item chosen" and "rejected" cues; long hold fires `onLeave`; an unmatched up is ignored; the interrupt drops a press
    - Append the build-log row for 11.2
    - _Requirements: 2.3, 2.5, 4.7, 4.8, 4.9, 5.1, 5.2, 5.6, 5.7, 5.8, 6.9_

  - [x] 11.3 Build the Phrases_Screen
    - New `src/ui/phrases/PhrasesScreen.tsx` and `phrases.css` as in design Component 15: shared Header titled "Phrases", visible list title, `ScanList`, the empty-list line, the "Last said" line, the speech-unavailable and memory-only notices, `HoldMeter` with zones Next, Choose, Back, `BrassKey` with the scan hint and at least a third of the viewport height, and a `LiveRegion`. Tokens only. JSDoc documents the switch path
    - Append the build-log row for 11.3
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.7, 3.8, 3.9, 3.10, 5.4, 5.5, 5.7, 12.8, 23.1_

  - [x] 11.4 Write Phrases_Screen component tests
    - New `src/ui/phrases/PhrasesScreen.test.tsx`: the empty-list line; the "Last said" line after speaking; both notices; meter zone names Next, Choose, Back; Unavailable text for Add current message with an empty Message
    - Append the build-log row for 11.4
    - _Requirements: 3.8, 3.9, 5.4, 5.7, 6.4, 6.10, 12.8_

- [x] 12. Alarm UI (`src/ui/alarm`)
  - [x] 12.1 Implement the Stop_Meter reading
    - New `src/ui/alarm/stop-meter.ts` with `stopMeterReading` and `stopMeterSteps` as in design Component 10
    - Append the build-log row for 12.1
    - _Requirements: 17.7, 21.1, 21.3_

  - [x] 12.2 Write property test for the Stop_Meter
    - **Property 22: The stepped Stop_Meter changes at most three times a second**
    - **Validates: Requirements 21.1, 21.3**
    - New `src/ui/alarm/stop-meter.property.test.ts`
    - Append the build-log row for 12.2

  - [x] 12.3 Implement the Alarm_Controller
    - New `src/ui/alarm/alarm-controller.ts` as in design Component 9: the only subscriber to the real hub; forwards events to the `screenHub` listeners only when the machine was idle; `down` carries the session's effective long hold for the source; `raise()` with deferred interrupts during a dispatch; `startAlarm` once per raise; `speak("I need help")` once from `overlayShown(raiseId)` when the speaker is available; `ensureRunning` on each down; one frame at a time from the Scheduler while a live press is down, ticks with `clock.now()`; on stop `stopAlarm`, `speaker.cancel()` and the "Alarm stopped" announcement; capture-phase `blur` and `visibilitychange` send `cancel-press`; never writes adaptive state; subscribes to the alarm sound status
    - Append the build-log row for 12.3
    - _Requirements: 13.7, 13.9, 15.1, 16.1, 16.2, 16.3, 16.4, 17.1, 17.2, 17.5, 17.6, 17.8, 17.9, 17.11, 17.12, 18.3, 19.1, 19.5, 19.6, 20.1, 23.2_

  - [x] 12.4 Write Alarm_Controller tests
    - New `src/ui/alarm/alarm-controller.test.ts` with fakes for the hub, clock, scheduler, sound, speaker and event targets: events forwarded only while idle; interrupts deferred during a dispatch; `startAlarm` once and `speak("I need help")` once after `overlayShown`, never with speech unavailable; a second raise repeats nothing; `stopAlarm`, `cancel()` and "Alarm stopped" on stop; the stopping press's up never reaches the screen; frames only while a live press is down; a capture-phase blur ends the press without stopping; two-switch dot and dash long holds both stop; adaptive state unchanged
    - Append the build-log row for 12.4
    - _Requirements: 13.7, 16.1, 16.2, 16.3, 17.1, 17.2, 17.5, 17.6, 17.8, 17.9, 17.12, 19.5_

  - [x] 12.5 Build the AlarmOverlay
    - New `src/ui/alarm/AlarmOverlay.tsx`, `StopMeter.tsx` and `alarm.css` as in design Component 11: fixed full-viewport `alertdialog` on `--color-ink`, "Help needed" heading in `--color-alarm` at `clamp(64px, 14vw, 160px)` that wraps between words, the instruction line in `--color-paper`, the Stop_Button in a top bar (pointer click with `detail > 0` or Enter only), a switch-target body, the one-time `role="alert"` text, the status lines, the Stop_Meter with "Keep holding to stop", focus moved to the dialog and restored on unmount, `overlayShown(raiseId)` after the first render, the once-per-second border band, and no animation under Reduced_Motion. Tokens only
    - Append the build-log row for 12.5
    - _Requirements: 14.1, 14.2, 14.3, 14.4, 14.5, 14.6, 14.7, 14.8, 14.9, 16.1, 17.7, 17.10, 18.1, 18.2, 20.2, 20.3, 20.4, 20.5, 20.6, 21.1, 21.2, 21.3, 23.1_

  - [x] 12.6 Write AlarmOverlay component tests
    - New `src/ui/alarm/AlarmOverlay.test.tsx`: an `alertdialog` named by the heading; focus on the dialog and restored after unmount; a click with `detail = 0` and a Space key do not stop it, a pointer click and Enter do; the body has the switch-target attribute; each status line per status, none for `playing`; the speech line; no animation class under reduced motion; the Stop_Meter text while a live press is down
    - Append the build-log row for 12.6
    - _Requirements: 14.6, 14.7, 17.7, 17.10, 18.1, 18.2, 20.2, 20.3, 20.4, 20.5, 20.6, 21.3_

- [x] 13. Checkpoint: UI modules
  - Run `npm run check`. Fix code, not tests
  - Ensure all tests pass, ask the user if questions arise. Append the build-log row for 13

- [x] 14. App shell (`src/app`)
  - [x] 14.1 Wire the App
    - `src/app/services.ts`: add `phrases`, `alarm` (built with the real hub, window and document) and `env` to `AppServices`; the session from 6.4 is shared by every controller
    - `src/app/App.tsx`: optional `services` and `initialScreen` props; start the Alarm_Controller once; render the screen inside an `inert` container while the Alarm is active, then the `AlarmOverlay`, then the App's `LiveRegion`; Compose gets `alarm.screenHub`, `onAlarmRequested={alarm.raise}` and `onNavigate`; `phrases` renders `PhrasesScreen` with `onLeave` back to Compose; `learn`, `settings` and `about` render a small `ScreenPlaceholder` whose press goes to Compose (D5)
    - Append the build-log row for 14.1
    - _Requirements: 1.2, 2.1, 4.5, 4.6, 13.1, 13.3, 13.8, 13.9, 14.6, 17.1, 19.2, 19.3, 19.5_

  - [x] 14.2 Write App tests
    - Extend `src/app/App.test.tsx`: for each of welcome, compose, learn, phrases, settings and about, raising the Alarm shows the overlay above the screen with the screen container `inert`, and stopping shows the same screen again; moving Compose to Phrases and back keeps the Message and log
    - Append the build-log row for 14.2
    - _Requirements: 2.1, 13.8, 14.6, 19.2, 19.3, 24.5_

  - [x] 14.3 Extend the layering test
    - In `src/compose/layering.test.ts`: `src/engine/alarm-machine.ts` imports nothing outside the engine; `src/state/phrases*.ts` import nothing from `src/ui`; `src/ui/alarm` and `src/ui/phrases` do not import `src/app`; no file under `src/engine/alarm-machine*`, `src/state/phrases*`, `src/ui/phrases` or `src/ui/alarm` (tests excluded) calls `Date.now`, `performance.now`, `setTimeout` or `setInterval`; `src/speech/sound-service.ts` and `alarm-sound.ts` call none of them either
    - Append the build-log row for 14.3
    - _Requirements: 12.11, 15.8, 23.2, 23.3, 23.5, 23.7_

- [x] 15. Checkpoint: app shell
  - Run `npm run check`, `npm run build` and the existing end-to-end suite with `npm run test:e2e`, including the menu "fits 360 by 640" test. If the longer menu no longer fits, raise it as a conflict; do not loosen the test
  - Ensure all tests pass, ask the user if questions arise. Append the build-log row for 15

- [x] 16. End-to-end tests (`tests/e2e`, Space only)
  - [x] 16.1 Add the scan-list helpers
    - In `tests/e2e/helpers/switch.ts`: `highlightedScanLabel(page)`, `scanListTo(page, label, maxTaps = 40)`, and the set-up-only `setTheme(page, theme)` that sets the theme class on `<html>` with `page.evaluate` (not an operator action)
    - Append the build-log row for 16.1
    - _Requirements: 24.6_

  - [x] 16.2 Write the speak-a-phrase test
    - New `tests/e2e/phrases.spec.ts`: `installFakeSpeech`, `openApp`, `wake`, `longHold`, `scanTo("Phrases")`, `hold`; `tap`, `tap`, `hold`; `spokenTexts` contains "Thank you"; `longHold` back to Compose; the Conversation_Log shows "Thank you"
    - Append the build-log row for 16.2
    - _Requirements: 1.2, 4.1, 4.2, 4.4, 4.5, 5.1, 5.2, 24.7_

  - [x] 16.3 Write the edit-flow and back tests
    - In `tests/e2e/phrases.spec.ts`: key "HI", open Phrases, add it with Add current message (the list ends with "Hi"); Edit phrases, choose "Hi", Move up ("Hi" is ninth, "Moved up. 9 of 10" announced); Delete with its Confirmation_Step ("Hi" gone); Restore defaults with its Confirmation_Step (the Default_Phrases). Check the visible list after each step
    - A second test: a long hold in the Edit_List, the Phrase_Actions and a Confirmation_Step each goes back one level, and the highlight does not move while fake time runs for 60 s
    - Append the build-log row for 16.3
    - _Requirements: 4.9, 6.1, 6.2, 7.1, 7.3, 7.4, 7.5, 8.1, 8.2, 9.1, 9.2, 9.3, 10.1, 10.2, 10.3, 24.8_

  - [x] 16.4 Write the SOS alarm test
    - New `tests/e2e/alarm.spec.ts`: key "HI", then `keyPattern("...---...")`; the overlay is visible and `spokenTexts` contains "I need help"; `tap` and `hold` leave it shown; a long hold stops it while Space is still down (check after `runFor` of the long hold before keyup); Compose shows "Hi" unchanged
    - Append the build-log row for 16.4
    - _Requirements: 13.1, 13.4, 16.1, 17.2, 17.3, 19.2, 19.3, 24.9, 24.10_

  - [x] 16.5 Write the menu alarm test
    - In `tests/e2e/alarm.spec.ts`: `longHold`, `scanTo("Alarm")`, `hold`; the overlay appears and stays after the release and through 30 s of fake time, until a `longHold` stops it
    - Append the build-log row for 16.5
    - _Requirements: 13.3, 19.6, 24.11_

  - [x] 16.6 Write the accessibility tests
    - New `tests/e2e/phrases-alarm-a11y.spec.ts`: for Telegraph, High contrast and Paper, run `AxeBuilder` with the `color-contrast` rule enabled on the Phrases_Screen, the Edit_List, the Delete Confirmation_Step and the Alarm_Overlay, reached with Space only; `violations` is empty. Call `page.clock.resume()` before axe, as the existing a11y tests do. At 360 × 640, the Phrases_Screen has no page scroll and a Brass_Key at least a third of the height
    - Append the build-log row for 16.6
    - _Requirements: 3.4, 3.7, 14.8, 24.12_

- [x] 17. Update the documentation
  - `README.md`: Phrases and the Alarm in the features, the new folders (`src/ui/shared` contents, `src/ui/phrases`, `src/ui/alarm`, `src/compose/session.ts`), and the new unit, property and end-to-end tests
  - `.kiro/steering/structure.md`: add `ui/alarm/` to the tree (design D1)
  - `NOTICE.md`: no change expected, because the default phrases are our own strings and no dependency is added. Change it only if that turns out wrong
  - Append the build-log row for 17
  - _Requirements: 25.3_

- [x] 18. Final checkpoint: full suite and summary
  - Run `npm run check` and `npm run test:e2e` until both pass, fixing code rather than tests
  - Confirm the README matches the commands, structure and features, and NOTICE.md is current
  - Write a short summary in the final message and as the build-log row for 18: unit and property test counts, end-to-end counts (passed and skipped), counter-examples found, and open questions (the unconfirmed decisions 1 to 16 and D1 to D6, menu fit at 360 × 640, alarm loudness on a real device)
  - Ensure all tests pass, ask the user if questions arise. Nothing is committed
  - _Requirements: 24.13, 24.14, 25.1, 25.2, 25.4_

## Notes

- Every task is required. No sub-task is marked optional, at the user's request and in line with the other specs in this repository.
- Task 0 references the follow-up tasks in `morse-engine` (23 to 26), `suggestions-and-shorthand` (22 to 25) and `compose-screen` (14 and 15) rather than copying them. Their own files hold the steps and their own ticks. Task 1 does not start until 0.6 passes.
- The tests the user named are: phrase-list properties for no duplicates (Property 1, task 1.4), length changes only on add and delete (Property 2, task 1.5) and restore defaults (Property 6, task 2.3); Alarm_Machine example tests (3.2); Playwright for speaking "Thank you" and checking the log (16.2), SOS and long hold to stop (16.4), the edit flow (16.3), and axe with colour contrast on Phrases and the Alarm_Overlay in all three themes (16.6).
- Tasks follow the layering: `data` and `state` and `engine` (1 to 3), `speech` (5), `compose` (6), `ui` (8 to 12), `app` (14), end-to-end (16). Tasks 6.4 and 9.1 wire their changes into the running app at once so no code is left orphaned until task 14.
- Checkpoints 0.6, 4, 7 and 13 run `npm run check`. Checkpoint 15 adds `npm run build` and the full end-to-end suite. Task 18 runs `npm run check` and `npm run test:e2e`.
- Requirement 25.1 and 25.2 apply to every task through the rules at the top.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["0.1", "0.5"] },
    { "id": 1, "tasks": ["0.2"] },
    { "id": 2, "tasks": ["0.3", "0.4"] },
    { "id": 3, "tasks": ["0.6"] },
    { "id": 4, "tasks": ["1.1", "3.1"] },
    { "id": 5, "tasks": ["1.2", "3.2"] },
    { "id": 6, "tasks": ["1.3", "1.4", "1.9", "2.1", "3.3"] },
    { "id": 7, "tasks": ["1.5", "1.10", "2.2", "3.4"] },
    { "id": 8, "tasks": ["1.6", "3.5"] },
    { "id": 9, "tasks": ["1.7", "3.6"] },
    { "id": 10, "tasks": ["1.8", "3.7"] },
    { "id": 11, "tasks": ["2.3"] },
    { "id": 12, "tasks": ["4"] },
    { "id": 13, "tasks": ["5.1", "6.1"] },
    { "id": 14, "tasks": ["5.2", "5.3", "6.2"] },
    { "id": 15, "tasks": ["5.4", "6.3"] },
    { "id": 16, "tasks": ["5.5", "6.4"] },
    { "id": 17, "tasks": ["7"] },
    { "id": 18, "tasks": ["8.1", "8.3", "12.1"] },
    { "id": 19, "tasks": ["8.2", "8.4", "8.5", "12.2"] },
    { "id": 20, "tasks": ["9.1", "10.1", "12.3"] },
    { "id": 21, "tasks": ["9.2", "10.2", "12.4", "12.5"] },
    { "id": 22, "tasks": ["10.3", "11.1", "12.6"] },
    { "id": 23, "tasks": ["10.4", "11.2", "11.3"] },
    { "id": 24, "tasks": ["10.5", "11.4"] },
    { "id": 25, "tasks": ["10.6"] },
    { "id": 26, "tasks": ["10.7"] },
    { "id": 27, "tasks": ["10.8"] },
    { "id": 28, "tasks": ["13"] },
    { "id": 29, "tasks": ["14.1", "14.3"] },
    { "id": 30, "tasks": ["14.2"] },
    { "id": 31, "tasks": ["15"] },
    { "id": 32, "tasks": ["16.1"] },
    { "id": 33, "tasks": ["16.2", "16.4", "16.6"] },
    { "id": 34, "tasks": ["16.3", "16.5"] },
    { "id": 35, "tasks": ["17"] },
    { "id": 36, "tasks": ["18"] }
  ]
}
```
