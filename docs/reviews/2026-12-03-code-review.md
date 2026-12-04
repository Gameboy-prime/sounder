# Code review, 3 December 2026

The report of the `code-reviewer` agent (`.kiro/agents/code-reviewer.json`), run read-only on commit 24c1567 with `kiro-cli chat --agent code-reviewer`. It is kept unchanged as the input to the `code-health` spec; the Resolution section at the end records what was done with each finding.

## Findings

1. **File:** `src/ui/compose/compose-controller.ts:166-766`. **Wrong:** One closure of about 600 lines holds 23 `let` variables and about 35 inner functions. It has at least eight jobs:
   - wiring the keyer (`runKeyer`, `handleOutputs`);
   - the menu state machine (`menuOpen`, `scan`, `confirming`, `submenu`, `savedIndex`, `items`, `openMenu`, `menuChoose`, `finishChoice`, `menuBack`);
   - building the menu view (`menuView`, `menuItemView`, `submenuItems`);
   - suggestion memoising and announcing (`viewMemo`, `suggestionKey`, `announceSuggestions`);
   - menu actions (`actions`, with `pendingNavigation` and `choiceAnnouncement`);
   - press feedback and frame scheduling (`onSwitch` at 613 and `schedule`);
   - applying settings (`applySettings`);
   - three listener sets plus the lifecycle.

   The file is over 300 lines and its header gives no reason. `choiceAnnouncement` and `pendingNavigation` are side channels that `actions` sets and `finishChoice` reads, so the order of calls matters and nothing says so. `menuChoose` (521-560) has four levels of branching.

   **Why it matters:** To change one menu rule, a reader must hold all 23 variables in mind. The rules for confirm, submenu and back are only reachable through the whole controller.

   **Change:** Follow the pattern `phrases-nav.ts` and `settings-nav.ts` already use.
   - Add `src/ui/compose/menu-nav.ts`, a pure reducer over `{ open, scan, confirming, submenu, savedIndex }` with effects (`announce`, `run-action`, `close`, `navigate`). It holds `openMenu`, `closeMenu`, `menuNext`, `menuChoose`, `menuBack`, `leaveConfirmation` and `leaveSubmenu`, and it also produces the `MenuView`.
   - Add `src/ui/compose/suggestion-tracker.ts` for `currentSuggestions`, `announceSuggestions`, `viewMemo` and `suggestionKey`.
   - Move the `actions` object into `compose-actions.ts`.
   - Move press, frame and subscribe handling to the shared helper in finding 2.

   What remains in `compose-controller.ts` should be about 150 lines that connect these parts.

2. **File:** press, frame and listener handling in `src/ui/compose/compose-controller.ts:613-700`, `src/ui/settings/settings-controller.ts:260-312`, `src/ui/phrases/phrases-controller.ts:208-270` and `src/ui/alarm/alarm-controller.ts` (frame loop and listeners). **Wrong:** `src/ui/shared/switch-presses.ts` exists to do this once. Only `learn-controller.ts` and `scan-screen-controller.ts` use it. Compose, Settings and Phrases each re-implement the same block, line for line: ignore a second down, `ensureRunning`, `startSidetone`, `playSounderDown`, `emit`, `schedule`, ignore an up with no down, `stopSidetone`, `playSounderUp`, then `schedule`, `onFrame`, `onInterrupt` and `stop`. Also copied in every controller:
   - the `listeners` Set with subscribe and unsubscribe, repeated nine times;
   - `onLeave`, `onAlarm` and `onNavigate` registration;
   - `announce(text)` with an incrementing id (compose, learn, phrases, scan-screen and others);
   - `unsubscribers`, `started` and `frameCancel`.

   The copies have already drifted. Phrases cancels its pending frame on up (about line 226), while Compose and Settings do not. Settings keeps a second press channel (`rawDownAt`) with its own sidetone calls.

   **Why it matters:** A fix to press feedback, such as the one-switch rule 8 stuck-press handling, has to be made in five places. Anyone reading Phrases will wonder whether its different frame handling is intentional.

   **Change:**
   - Move Compose, Phrases and Settings onto `createSwitchPresses`. Extend it so a second source of down and up events (the raw keys) can feed the same feedback path.
   - Add `src/ui/shared/emitter.ts` with `createEmitter<T>()` (`subscribe`, `emit`) and `createAnnouncer()` (`announce`, `current`). Replace the nine hand-written Sets and six `announce` copies with them.

3. **File:** `src/ui/learn/learn-controller.ts:65-379`. **Wrong:** One closure mixes four jobs:
   - the Learn view state machine (`openLesson`, `openGuide`, `showList`, `finish`, `leaveKeying`);
   - translating keyer outputs into lesson events (`handleOutput`);
   - an ad hoc scan list for the lesson list and the guide end (`onScanPress`, `chooseInList`, `chooseAtGuideEnd`, `scanLabel`, `GUIDE_END_ITEMS`);
   - progress saving.

   Specific smells:
   - `applyLesson` rebuilds `view` with `as LearnView` casts (about 149-152). Both the Guide and a Lesson have to be handled, and the casts hide that.
   - `scanLabel` hard-codes `["Start talking", "Lessons", "Close"]` at line 297, away from `learn-views.ts` where the other card labels live.
   - `runKeyer` (about 232-245) repeats the same sequence as compose's `runKeyer`: read `session.timing(source)`, call `keyerReduce`, call `session.setAdaptive`. See finding 5.
   - The test file has 6 tests for 379 lines.

   **Why it matters:** The scan behaviour of the list is written a third way, beside `scan-screen-controller.ts` and `phrases-nav.ts`. A change to the guide end means editing four functions that share one `view` variable.

   **Change:** Add `learn-nav.ts`, a pure reducer for the `list` and `guide-end` views using `scanReduce`, with labels from `learn-views.ts`. Add `keyer-to-lesson.ts` with `lessonEventFor(output): LessonEvent | "alarm" | null`. Replace the casts with a `withGuidance(view, text)` helper that handles both kinds. Leave the controller as a connector.

4. **File:** `src/ui/settings/settings-controller.ts:79-340`. **Wrong:** The controller holds 13 `let` variables and handles two input channels. One is the hub press. The other is raw key reading for Key_Capture and the Switch_Check (`rawKeys`, `rawDownAt`, `proofProgress`, `onRawDown`, `onRawUp`, `isProofKey`, `syncChecks` at 193). `syncChecks` also changes which sources the real hub has enabled (`deps.switches.setEnabledSources`, repeated in `stop()` at about 322). `apply` (175-190) snapshots adaptive state and the editor timing as side effects of moving between views. Only 7 tests cover it.

   **Why it matters:** The rules for "which source is on during a check" are in three places: `syncChecks`, `stop`, and the `back` branch of `settings-nav.ts`. A reader cannot tell what `apply` changes without reading all of it.

   **Change:** Add `settings-checks.ts`, a small object with `enter(view)`, `leave()`, `onRawDown` and `onRawUp`. It owns `rawKeys`, `rawDownAt`, `proofProgress` and the enabled-sources handling, and the controller calls it. Move `adaptiveSnapshot` and `editorTiming` into a `timing-guard.ts` that the `number` and `timing-check` views enter. Add controller tests for the Switch_Check, the Timing_Check and Reset everything.

5. **File:** controller pattern across `compose-controller.ts`, `learn-controller.ts`, `phrases-controller.ts` and `settings-controller.ts`. **Wrong:** The four solve the same problem in three ways.
   - Phrases and Settings have a pure navigator (`phrases-nav.ts`, `settings-nav.ts`) and a thin controller.
   - Compose keeps its menu rules inside the controller (finding 1).
   - Learn keeps its list rules inside the controller (finding 3).
   - Compose and Learn both run the same keyer step: `session.timing(source)`, `keyerReduce`, `session.setAdaptive`.
   - `structure.md` says `ui/` holds no Morse or timing logic. The controllers call `keyerReduce`, `classifyPress` and `scanReduce` directly. `layering.test.ts` only scans `.tsx` files for these calls, so controllers pass unchecked.

   **Why it matters:** A new screen has no single pattern to copy. The layering rule is not enforced where the logic actually is.

   **Change:**
   - Add `keyWithSession(session, keyer, event, source)` to `src/compose/session.ts`. Compose and Learn both call it.
   - Choose the navigator-plus-connector pattern for every controller (findings 1, 3 and 4).
   - Extend the layering test so `src/ui/**/*-controller.ts` may call only `scanGesture` and the injected services, and the keyer step goes through `keyWithSession`.

6. **File:** `src/state/offline-note-store.ts:18-30`, `src/state/vocabulary-store.ts:52-90`, `src/state/welcome-choice-store.ts:36-80`, `src/state/learn-progress-store.ts`, `src/state/vocabulary.ts:11-13`. **Wrong:**
   - `resolveStorage` is written three times: `guarded-storage.ts:98`, `offline-note-store.ts:18`, `vocabulary-store.ts:78`.
   - `vocabulary-store.ts` has its own `safeStorage` that does what `guardedStorage` does, except it has no newer-version guard. Settings and phrases freeze on a newer version. Vocabulary overwrites it.
   - Six stores use three patterns:
     - Zustand persist with `guardedStorage` (settings, phrases);
     - Zustand persist with `safeStorage` (vocabulary);
     - hand-rolled `try/catch` around `localStorage` (welcome, learn-progress, offline-note).
   - Settings, phrases and learn-progress report `persistence()` ("memory-only"). Vocabulary, welcome and offline-note do not.
   - `state/vocabulary.ts:11-13` and `vocabulary-store.ts:15` import from `../compose/suggest`. The arrows in `structure.md` point from `state` up into `compose`, not the other way. `layering.test.ts` forbids only `ui` and React in `state`, so this passes.

   **Why it matters:** The operator's own words are the data most worth protecting, and vocabulary is the store with the weakest guard. A reader cannot tell which failure behaviour each store has.

   **Change:**
   - Delete the two extra `resolveStorage` copies and `safeStorage`; use `guardedStorage` in the vocabulary store.
   - Add one `createValueStore` helper in `guarded-storage.ts` for the three hand-rolled stores, giving them `persistence()` too.
   - Move `extractLearning`, `checkShorthandEntry`, `normaliseWord` and `ShorthandFormatError` into `src/state/vocabulary-tokens.ts`, or move the vocabulary reducers into `compose/`. Add the rule to `layering.test.ts`.

7. **File:** knip, repository-wide. **Wrong:** Run with defaults (no config file), knip reports 2 unused files, 117 unused exports, 54 unused exported types and 1 duplicate export. No unused dependencies. Cases that are real dead exports:
   - `src/ui/compose/index.ts` and `src/ui/phrases/index.ts` are unused files. `App.tsx` imports `../ui/compose/ComposeScreen` and `../ui/phrases/PhrasesScreen` by deep path, but `../ui/about`, `../ui/learn` and `../ui/settings` through their barrels.
   - Exported but used only in their own file: `withUnit` (`step-sets.ts:90`), `targetView` (`learn-views.ts:106`), `deleteTitle` (`phrases-nav.ts:97`), `isUnmatched` (`tree-layout.ts:238`), `isAllowed` (`suggest.ts:73`), `stripSource` (`offline-guard.mjs:41`), `sanitiseProgress`, `sanitiseTiming`, `dotDashThresholdMs`, `enforceLimits`, `migrateWelcomeChoice`.
   - Unused constants: `LEARN_TITLE`, `FIRST_MINUTE_LABEL`, `DASH_INSTRUCTION`, `TAPE_WINDOW_MS`, `MIN_TREE_WIDTH`, `MAX_TREE_WIDTH`, `REFERENCE_WIDTH`, `REFERENCE_RADII`, `NODE_GAP`, `MAX_CODE_LENGTH`, `COMPOSE_KEY_HINT`, `SOURCE_LABEL`, `ANY_SWITCH_LABEL`, `METER_SCALE`, `PRESS_PULSE_MS`, `LETTER_PULSE_MS`.
   - Roughly 70 of the 117 are re-exports in barrels: `src/state/index.ts` (about 45), `src/speech/index.ts`, `src/compose/suggest/index.ts`, `src/ui/alarm/index.ts`.
   - Unused test helpers: `FakeDocumentTarget`, `GENERATED_KEYS`, `TEST_BLOCKLIST`, `commandArb`, `keyerOutputArb`, `RIG_WORD_LIST`, `createFakeTarget`, `visibleCharacterArb`, and `createFakeSound` re-exported by `ui/compose/test-helpers.ts:28`.
   - `src/compose/test-helpers.ts` exports both `characterArb` and `visibleCharacterArb` for the same value (knip's duplicate-export report).

   **Why it matters:** `tech.md` bans unused exports. A reader cannot tell the real public surface of `state` from the leftovers.

   **Change:** Delete the two unused index files and use deep imports consistently, or use the barrels everywhere. Drop the `export` keyword from names used only in their own file. Trim `state/index.ts`, `speech/index.ts` and the other barrels to the names other folders import. Delete the unused test helpers. Add `knip` as a devDependency with a `knip.json` and add it to `npm run check`. Today `npx` downloads it each time.

8. **File:** shared types and names across controllers: `src/ui/compose/compose-controller.ts:60-63`, `:93-98`, `:130-131`, `src/ui/phrases/phrases-controller.ts:32,43,86-90`, `src/ui/phrases/phrases-nav.ts` and `src/ui/settings/settings-nav.ts`. **Wrong:**
   - `Announcement` (`compose-controller.ts:60`, used by `StatusLine.tsx`) is the same `{ id, text }` shape as `LiveAnnouncement` in `shared/LiveRegion.tsx:4`.
   - `WallClock` is defined in `compose-controller.ts:95`. `phrases-controller.ts`, `app/services.ts` and the test helpers import it from there, and phrases re-exports it.
   - A comment at the `ScreenHub` re-export (about line 93) says it is "re-exported for existing importers". That is a leftover from a move.
   - `Press` is declared in three controllers.
   - `NavResult`, `NavInput`, `INITIAL_VIEW`, `navReduce`, `normaliseView` and `itemAnnouncement` appear in both `phrases-nav.ts` and `settings-nav.ts` with different shapes.
   - Test fakes live in the wrong place: `createFakeScreenHub` is in `ui/phrases/test-helpers.ts` but the Learn tests import it, and the alarm helpers import `ui/compose/test-helpers`.

   **Why it matters:** Phrases depends on the Compose controller for a clock type. Readers cannot guess where a shared type lives.

   **Change:** Use `LiveAnnouncement` everywhere and delete `Announcement`. Move `WallClock` to `src/ui/shared/wall-clock.ts`. Move `Press` into `switch-presses.ts` as `FinishedPress`'s sibling. Remove the stale re-exports. Rename the navigator types `PhrasesNavResult` and `SettingsNavResult`, or put the shared scan types in `shared/`. Move the fakes to `src/ui/shared/test-helpers.ts`.

9. **File:** files over about 300 lines with no stated reason in the header (tests excluded): `src/ui/compose/compose-controller.ts` (766), `src/ui/learn/learn-controller.ts` (379), `src/ui/settings/settings-controller.ts` (360), `src/ui/alarm/alarm-controller.ts` (342), `src/ui/phrases/phrases-nav.ts` (338), `src/engine/keyer.ts` (334), `src/ui/phrases/phrases-controller.ts` (325), `src/ui/settings/settings-model.ts` (319), `src/ui/settings/settings-nav.ts` (316), `src/speech/sound-service.ts` (303). **Wrong:** Each exceeds the limit in `tech.md` and none says why. **Why it matters:** Readers cannot tell whether the size is deliberate. The controllers should shrink (findings 1 to 4). **Change:** Split the controllers as above. For `keyer.ts` and `sound-service.ts`, either state in the header why they stay whole, or split them: `sound-service.ts` into the sidetone, the cues and the alarm hook; `keyer.ts` by moving `gap` and `tick` handling out.

10. **File:** `src/ui/settings/settings-nav.ts`, `settings-model.ts`, `settings-views.ts`, `settings-snapshot.ts`, `src/ui/phrases/phrases-nav.ts`, `phrases-controller.ts`, `src/engine/keyer.ts:274-306`, `src/compose/suggest/rank.ts:38-39`. **Wrong:**
    - `ctx` appears about 100 times as a parameter name in the settings and phrases navigators. In `sound-service.ts` the same abbreviation means the audio context.
    - `cur` is used in `keyer.ts` (274-306).
    - `cb` is used in `rank.ts:38`.
    - Single-letter `v` stands for a view in `phrases-nav.ts` and `learn-controller.ts`.
    - Spec-glossary names with underscores (`Number_Editor`, `Key_Capture`, `Switch_Check`, `Hold_Meter`, `Stop_Button`, `Lesson_List`) appear in comments and test names but are not in the vocabulary of `structure.md`.

    **Why it matters:** `tech.md` allows only `ms`, `id`, `wpm` and `url` as abbreviations. Two meanings of `ctx` in neighbouring folders is a trap.

    **Change:** Rename `ctx` to `context` in the navigators (`SettingsContext` is already the type name) and `audio` in `sound-service.ts`. Rename `cur` to `current`, `cb` to `candidateB`, `v` to `view`. Add the glossary names to the steering vocabulary or write them as plain words in comments.

11. **File:** comments that describe a past design or cite spec numbers: `src/ui/alarm/alarm-controller.ts:1-33`, `src/app/App.tsx` (the "Ready_Note and Update_Item: as before" line), `src/ui/compose/compose-controller.ts` (the `suggestions` field comment "exactly as before this feature" and the stale re-export comment), `src/ui/compose/compose-controller.test.ts:557` ("without a suggestion service behaves as before"), `src/ui/settings/settings-controller.ts:1-20`. **Wrong:**
    - "As before" points to a state that no longer exists in the code.
    - `alarm-controller.ts` opens with a 33-line header that cites more than ten requirement numbers ("Requirements 17.1, 17.5, 18.3", "Requirement 13.9") and restates what the functions below do.
    - Comments such as "Feedback first, within the same frame" sit next to code that says the same.

    **Why it matters:** A reader without the spec cannot use the numbers. "As before" cannot be checked. The long headers repeat the code.

    **Change:** Replace "as before" with the actual behaviour in one sentence. Cut the alarm header to why the controller is the only hub subscriber, how interrupts are deferred, and why a press that began before the alarm is ignored. Put the requirement numbers in the spec, not the code.

12. **File:** `try/catch` blocks that return a fallback with no comment: `src/app/carry-over.ts:44,85,106`, `src/input/gamepad-source.ts:66`, `src/state/vocabulary.ts:249`, `src/state/vocabulary-store.ts:57,82`, `src/state/welcome-choice-store.ts:40,55`, `src/state/offline-note-store.ts:22,37`, `src/state/learn-progress-store.ts:37`, `src/state/guarded-storage.ts:39,48,102`, `src/speech/speaker.ts:32`, `src/speech/sound-service.ts:71,256`, `tools/hooks/write-guard.mjs:95`, `tools/icons/generate-icons.mjs:71`. **Wrong:** `tech.md` asks every deliberate ignore to carry a comment saying why it is safe. These do not. Others in the same files do (`carry-over.ts:97`, `offline-note-store.ts:46`), so the rule is applied unevenly. Separately, when `welcome-choice-store` and `offline-note-store` fail to read or write, nothing tells the operator or the helper. **Why it matters:** A silent fallback looks like a swallowed error. **Change:** Add a one-line reason to each (for example "Storage blocked: start with no choice"). Where the failure matters to the operator, report it through `persistence()` as in finding 6. The `suggestion-service.ts` catches call `fail()`, which sets a visible status, and are fine.

13. **File:** tests. `src/ui/learn/learn-controller.test.ts:25-32` and about 70-100, `src/ui/compose/compose-controller.test.ts:302-324`, `:414`, the `W`, `T`, `R`, `A`, `N`, `AR` constants (about 283-290), `src/ui/settings/settings-controller.test.ts`. **Wrong:**
    - The Learn test copies a Morse table (`MORSE`) from the codec, and the compose suggestion tests copy codes as `W = ".--"`. `tech.md` says never copy logic from the code under test. Use `encode()` from the engine.
    - Magic press lengths (120, 720, 800, 1100, 2500) appear with no names. `r.press(800); // Lesson 1` hides that 800 means "hold".
    - The test at `compose-controller.test.ts:302` monkey-patches `service.compute` and `sound.playLetterCommitted` and clears `sound.calls.length = 0` mid-test. That tests call order, not what the operator experiences.
    - The test at `:414` ("Clear learned words: Cancel and long hold keep, confirm clears and shows the notice until the next press") checks four behaviours.
    - The controllers have very uneven coverage: Compose 55 tests, Phrases about 20, Learn 6, Settings 7.
    - `compose-controller.test.ts` is 988 lines in one file.

    **Why it matters:** The tests that cover the newest controllers say the least, and the long ones are hard to read as specifications.

    **Change:** Add `keyText(rig, "WTR")` helpers built on `encode()`, with named `TAP_MS`, `HOLD_MS`, `LONG_HOLD_MS`. Split the 414 test into four. Replace the call-order test with a check that the letter cue is in `sound.calls` when the suggestions announcement appears. Split the compose test file by area (menu, suggestions, lifecycle). Add Learn and Settings tests for each effect type.

14. **File:** `tsconfig.json:25-34`, `vite.config.ts:57-66`, `vitest.config.ts:51-60`. **Wrong:** The `@engine`, `@input`, `@compose`, `@speech`, `@state`, `@data`, `@ui` and `@app` aliases are declared in all three files and no source file uses them (all imports are relative). **Why it matters:** Three copies of dead configuration suggest a convention that does not exist, and could mislead someone writing a new import. **Change:** Delete the alias blocks from all three files.

## Checks I ran

- `npm run check`: passed. Typecheck, ESLint and Prettier are clean, and 132 test files with 1,100 tests pass in the unit project. The perf project passes.
- `npx knip`: exit 1. It ran with its defaults (no config file) and `npx` downloaded knip 6.51.0 because it is not a devDependency. It reported 2 unused files, 117 unused exports, 54 unused exported types and 1 duplicate export, and no unused dependencies. See finding 7.
- `git status --short`: clean working tree.
- `grep` for `console.*`, `debugger`, `TODO`, `FIXME`, `any`, `eslint-disable` and `@ts-*`: none in `src/`. The only `console.log` in `src/` is in `suggest.perf.test.ts:89`, which prints test statistics. The rest are CLI output in `tools/`.
- `grep` for `src` importing `tools` or `tests`: none. For `engine` importing React or other folders: none, except `src/engine/lesson-engine.property.test.ts:3`, a test that imports `../data/lessons`.
- I did not run `npm run test:e2e` or read the e2e specs in `tests/e2e/` in depth. I read only the Playwright config. I did not read `check-pwa-build.mjs` or the icon and word-list tools in detail. The one-switch audit of the running app is the switch-auditor's job.

## Areas that are clean

- Formatting, types and lint: no findings.
- Engine layering: the engine imports nothing from React, the DOM or other `src/` folders, and nothing in `src/` imports `tools/`.
- Debug logging, commented-out code, TODO markers and `any`: none found.
- Hooks and agent definitions (`.kiro/hooks`, `.kiro/agents/code-reviewer.json`): each has one purpose and matches the README. I found nothing to report.
- `vite.config.ts` and `playwright.config.ts`: comments say why, and I found nothing to report apart from finding 14.

## The five changes that would most improve how the code reads

1. Split `compose-controller.ts` around a pure `menu-nav.ts` reducer, a suggestion tracker and a separate actions module (finding 1).
2. Move Compose, Phrases and Settings onto `createSwitchPresses`, and add shared emitter and announcer helpers to replace nine copies of the same boilerplate (finding 2).
3. Give every controller the navigator-plus-connector shape, starting with `learn-nav.ts` and `settings-checks.ts`, and route the keyer step through one `keyWithSession` function (findings 3, 4 and 5).
4. Unify the state stores on `guarded-storage.ts`, and fix `state` importing from `compose` (finding 6).
5. Clear the dead code knip found, add knip to `npm run check`, and delete the unused path aliases (findings 7 and 14).

## Resolution

Resolved by the `code-health` spec (`.kiro/specs/code-health`). The operator's experience did not change, with one exception: the vocabulary store now keeps data written by a newer version of Sounder instead of overwriting it (finding 6). Controller line counts before and after are in `docs/build-log.md`.

1. **Compose controller.** Split into `src/ui/compose/menu-nav.ts` (pure menu reducer and `MenuView`), `suggestion-tracker.ts`, `compose-actions.ts` and `compose-controller-types.ts`. `compose-controller.ts` went from 766 to 200 lines. `choiceAnnouncement` and `pendingNavigation` are gone: actions return an outcome and the controller carries it out in a fixed order.
2. **Press handling, emitters, announcers.** Compose, Phrases and Settings use `createSwitchPresses`, which now takes the raw-key channel Settings needs. New `src/ui/shared/emitter.ts` has `createEmitter` and `createAnnouncer`, used by every controller. **Frame decision:** on every up, a queued frame is cancelled, and a new one is asked for only while a press is down or the screen wants frames. Phrases already did this and a test pins it. Compose and Settings kept an idle frame queued after up, which no test relied on, and a screen that wants nothing should hold nothing. Property testing also found that a hub down followed by a raw key down could leave the sidetone off; one press slot now covers both channels.
3. **Learn controller.** New `learn-nav.ts`, `keyer-to-lesson.ts` and `withGuidance` in `learn-views.ts`. The `as LearnView` casts and the hard-coded label list are gone. The controller went from 379 to 283 lines and its tests from 6 to 20.
4. **Settings controller.** New `settings-checks.ts` (raw keys, switch check, enabled sources restored from one path) and `timing-guard.ts`. The controller went from 360 to 216 lines and its tests from 7 to 16, covering the switch check, the timing check and Reset everything.
5. **One pattern.** `keyWithSession` in `src/compose/session.ts` runs the keyer step for Compose and Learn. `layering.test.ts` now scans every `src/ui/**/*-controller.ts` as well as the `.tsx` files. The scan step of the scan-screen controller moved to `src/ui/shared/scan-step.ts`.
6. **State stores.** `guarded-storage.ts` has the only `resolveStorage`, plus `createValueStore`, which the welcome choice, learn progress and offline note stores use; all six stores report `persistence()`. Vocabulary persists through `guardedStorage`, and `safeStorage` is deleted. The vocabulary model moved to `src/compose/vocabulary.ts` and the store takes it as injected rules, because `src/compose/suggest` needs the same word helpers and may not import `src/state`. `src/app/vocabulary.ts` binds the two. A layering test forbids `src/state` importing `src/compose`. The welcome choice and learn progress stores now also keep newer stored data. Left: the `src/state/vocabulary-tokens.ts` route the review offered, because it breaks the existing layering test for `src/compose/suggest`.
7. **Dead code.** `knip` 6.51.0 is a pinned devDependency with `knip.json` and runs last in `npm run check`. The five screen barrels (About, Compose, Learn, Phrases, Settings) were deleted and `App.tsx` imports every screen by deep path. Unused exports, constants, types and test helpers were removed, and the remaining barrels re-export only what other folders import. `knip.json` has no ignores.
8. **Shared types and fakes.** `Announcement` is gone in favour of `LiveAnnouncement`; `WallClock` is in `src/ui/shared/wall-clock.ts`; `Press` is declared once in `switch-presses.ts`; the stale re-exports are removed. The navigators use distinct names (`PhrasesNavResult`, `SettingsNavResult`, `LearnNavResult`, `MenuResult` and matching input and initial-view names). Shared fakes are in `src/ui/shared/test-helpers.ts` and no screen's helpers import another's. Left: `normaliseView`, `itemAnnouncement`, `navItems` and `navTitle` exist in both the phrases and settings modules; they are functions, not shared types.
9. **File size.** Every controller is at most 300 lines except `alarm-controller.ts` (318), whose header says why: routing, interrupts and stopping share one dispatch. `phrases-nav.ts`, `settings-nav.ts`, `settings-model.ts`, `keyer.ts` and `sound-service.ts` stay whole and each header gives the reason. Left: `keyer.ts` and `sound-service.ts` were not split, so their engine and sound tests are untouched.
10. **Names.** `ctx`, `cur`, `cb` and the single-letter `v` for a view are renamed (`context`, `audio`, `current`, `candidateB`, `view`), as are `opts`, `cfg` and `rej`. The underscored glossary names are plain words in comments, including CSS comments. Left: single-letter names for callback parameters (`e`, `el`, `i`) in some tests.
11. **Comments.** "As before", requirement, decision and task numbers are removed from `src/`, `tests/` and `tools/`. The Alarm and Settings controller headers say why the module exists and its switch path. Left: the `Feature: <spec>, Property N` tags on older property tests, which name a property and not a requirement.
12. **Catch blocks.** Every fallback catch in `src/` and `tools/` has a one-line reason. The welcome choice and offline note stores report `"memory-only"` from `persistence()` when storage fails.
13. **Tests.** Morse comes from `encode()` through `codeOf` and `keyText`, and press lengths from `TAP_MS`, `HOLD_MS` and `LONG_HOLD_MS`. `compose-controller.test.ts` is split into keying, menu, suggestions and lifecycle files, each under 400 lines. The Clear learned words test is five tests, and the call-order test now checks that the letter cue is in `sound.calls` when the suggestions announcement appears.
14. **Path aliases.** The `@engine` to `@app` aliases are deleted from `tsconfig.json`, `vite.config.ts` and `vitest.config.ts`.
