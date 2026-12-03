# Build log

One line per task: date, task, what changed, and anything surprising. The first table is the `morse-engine` spec (`.kiro/specs/morse-engine/tasks.md`). New rows are appended by the `build-log` hook.

| Date | Task | What changed | Surprises and findings |
|---|---|---|---|
| 2026-12-01 | 1.1 Types | Added `SwitchSource`, `CommandCode`, `DecodeResult`, `AdaptiveState`, `KeyerState`, `ScanState`, `ScanEvent`, `ScanResult`; `switchId` on events; `element` and `rejected` outputs carry sequences. | None. |
| 2026-12-01 | 1.2 Config | `clampTimingConfig` and `defaultTimingConfig` in `config.ts`. | None. |
| 2026-12-01 | 2.1 Codec | 57-entry table, `encode` (with `[]` for a space), `decode` returning `DecodeResult`, `normalise`. | A first draft gave the Space command the sequence `..--..`, which is `?`; the spec's `..--` is different. A script check confirmed the 57 sequences are distinct before the real table was written. |
| 2026-12-01 | 2.2 Codec examples | `codec.test.ts`. | None. |
| 2026-12-01 | 3 Codec properties | Properties 1 and 2. | `fc.stringOf` does not exist in fast-check 4; strings are built with `fc.array(...).map(join)`. |
| 2026-12-01 | 4.1 Classifier | `classify` with four exclusive branches. | None. |
| 2026-12-01 | 4.2 Classifier examples | `classifier.test.ts`, every boundary. | None. |
| 2026-12-01 | 5 Classifier properties | Property 7. | None. |
| 2026-12-01 | 6.1 Adaptive | Gap clustering on the sorted window, medians, then a 25 percent step limit and a 1.5 × unit threshold. | The step limit and fixed threshold were both later found wrong (tasks 15.1 to 15.3). |
| 2026-12-01 | 6.2 Adaptive examples | `adaptive.test.ts`. | None. |
| 2026-12-01 | 7 Adaptive properties | Properties 4 and 5. | **Counter-example:** starting unit 561 ms against a 60 ms dot (D = 132 ms). Under the 25 percent step limit, the threshold after 12 presses was 112.33 ms, just above the shortest dash (112.2 ms); it needed 13 presses. The property was then widened to 20 presses and given an early exit when the estimate had not moved, which weakened it. Review rejected that; see 15.3. A second issue: `resetAdaptive` used `2 × unit` while updates used `1.5 × unit`, so "threshold = 1.5 × unit" failed on a fresh state. |
| 2026-12-01 | 8.1 Scan | `reduce` and `updateListLength`. | None. |
| 2026-12-01 | 8.2 Scan examples | `scan.test.ts`. | None. |
| 2026-12-01 | 9 Scan properties | Property 10. | None. |
| 2026-12-01 | 10.1 Keyer | Reducer with explicit branches, `element` on up, long hold commits first, two-switch mode. | **Bug found by example tests:** after a letter commit the keyer went to `idle`, and `tick` ignored `idle`, so no word space was ever emitted. Fixed by staying in `gap` after a commit. |
| 2026-12-01 | 10.2 Keyer examples | `keyer.test.ts`. | The "dot press emits nothing" test from the first plan was replaced: a dot emits `element` at once. |
| 2026-12-01 | 11 Keyer properties | Properties 3, 6, 8, 9. | All passed first time, which turned out to mean they were too weak (task 20). |
| 2026-12-01 | 12 Public API | `index.ts` named exports. | None. |
| 2026-12-01 | 13 Checkpoint | `npm run check` passed with 106 tests after removing unused imports and parameters. | None. |
| 2026-12-03 | 14.1 Effective timing | New `effective-timing.ts`: `effectiveTiming(config, adaptive)` returns the timings in force in ms. | **Review finding:** adaptation was never wired into behaviour. The keyer updated the adaptive state, but classification and the pause checks read only the static config, so learned timing had no effect. The adaptive property tests passed because they tested `adaptive.ts` alone. Property 11 now tests learning through the keyer. |
| 2026-12-03 | 14.2 Classifier via effective timing | `classifyPress(duration, timing)`; `classify(duration, config, adaptive?)`. | None. |
| 2026-12-03 | 14.3 Keyer via effective timing | `reduce` resolves `effectiveTiming` once per event and uses it for every threshold and pause. | None. |
| 2026-12-03 | 15.1 Adaptive revision | `calibrated` flag; geometric-mean threshold; step limit removed; median ratio guard 1.6. | Detecting "calibrated" by comparing the estimate with the configured unit would misfire if they happen to be equal, so it is now an explicit flag. The 1.8 guard (from the brief) rejected the operators the requirement covers: worst-case median ratio is 0.85 × 2.2 / 1.15 ≈ 1.63. |
| 2026-12-03 | 15.2 Adaptive examples | Step-limit and 1.5 × unit tests replaced with geometric-mean and one-step convergence tests. | None. |
| 2026-12-03 | 15.3 Property 4 restored | Exactly the stated conditions (12 presses, at least 3 of each, D in [2.2 d, 4.5 d], 15 percent jitter, any valid starting unit), no early exit, plus a fixed worst case. | With the guard put back to 1.8, the property still passed with uniform jitter and with jitter weighted to ±15 percent. It failed once the explicit worst case was added. **Counter-example with the guard at 1.8:** d = 60 ms, D = 132 ms, starting unit 60 ms, 7 dots at +15 percent and 5 dashes at −15 percent. |
| 2026-12-03 | 15.4 Property 14 | Robustness: one press of any duration moves the unit by at most 25 percent in a window of 5 to 9 presses of each kind. | None. Medians give this without a step limit. |
| 2026-12-03 | 16.1 `spaceArmed` | One flag replaces `messageHasContent` and `spaceEmitted`. | **Review finding (space-after-command bug):** a Delete command followed by a pause appended a space, and a Space command followed by a pause gave two spaces. Also found while implementing: clearing the flag on `down` would let a bounce disarm the word space, so only an accepted press clears it. |
| 2026-12-03 | 16.2 Ignored presses | An ignored press keeps `lastUpTime`, the sequence and `spaceArmed`, and restores its phase. | **Review finding:** a tremor bounce during a pause reset the gap timer and delayed the letter commit. |
| 2026-12-03 | 16.3 Commit timestamps | Commits are stamped with the moment the letter pause ran out, spaces with the moment the word pause ran out. | Needed for Property 12 to hold exactly: a bounce's `down` can notice an elapsed pause earlier than the next real press, which changed the output timestamps. |
| 2026-12-03 | 16.4 Keyer regressions | Examples for space after a command, a bounce during a pause, and word pause off then on. | Word pause off still armed a space, so re-enabling it gave a retroactive space; arming now requires word pause to be on. |
| 2026-12-03 | 17 Test generators | `test-helpers.ts`: operators, jitter weighted to the extremes, warm-up, keying in an operator's rhythm. | None. |
| 2026-12-03 | 18 Property 11 | Adaptation end to end through the keyer. | No counter-example. Fails as expected when `effectiveTiming` ignores the adaptive state (d = 60, D = 132, starting unit 60, warm-up 3 dots and 9 dashes, text "6"). |
| 2026-12-03 | 19 Property 12 | Bounce immunity, adaptation off and on, outputs compared including timestamps. | No counter-example after 16.2 and 16.3. Fails as expected when an ignored press resets `lastUpTime`. |
| 2026-12-03 | 20.1 Property 13 | Every space follows a character, over structured and arbitrary streams. | No counter-example after 16.1. Fails as expected when commands arm a space (shrunk to a single `..--`). |
| 2026-12-03 | 20.2 Early exits removed | Properties 1, 3, 6, 8, 9 now check every case. | Property 6's sub-minimum test previously discarded about three quarters of its cases by early return. |
| 2026-12-03 | 20.3 Properties 3 and 8 widened | Multi-word text; Property 3 draws gaps from the whole tolerance band; Property 8 uses two-switch presses of any length. | Property 3 had never generated a word gap. **Counter-example in Property 8:** "?)" at unit 60 ms, with presses alternating just under the long hold and at the minimum press, decoded as "?NTT". The cause was the generator, not the keyer: a requested 419.99999999999977 ms press measured exactly 420 ms (the long hold) after floating-point addition, and a requested 30 ms press measured 29.99999999999994 ms. The generator now keeps 1 ms inside both limits and asserts the measured length. |
| 2026-12-03 | 20.4 Property 5 rewritten | Out-of-range configs are clamped, then the unit and every effective timing are checked against their ranges. | None. |
| 2026-12-03 | 20.5 Regression examples | 561 ms starting unit, worst-case median ratio, two-switch presses at exactly the long hold and just under the minimum press. | None. |
| 2026-12-03 | 21 Public API | Exports `effectiveTiming`, `EffectiveTiming`, `classifyPress`; usage notes in `index.ts`. | None. |
| 2026-12-03 | 22 Checkpoint | `npm run check` passes: 119 tests, 14 properties; property files passed 15 further runs with fresh seeds. | None. |

`switch-input` spec (`.kiro/specs/switch-input/tasks.md`)

| Date | Task | What changed | Surprises and findings |
|---|---|---|---|
| 2026-12-03 | 1.1 Types | Replaced `src/input/types.ts`: `SwitchEvent` now has `type`, `switchId`, `source`, `timestamp`; added the injected interfaces, config types and defaults; `SwitchEventKind` removed. | None. Nothing else in `src/` used the old shape. |
| 2026-12-03 | 1.2 Index | `index.ts` exports the new types and defaults. | None. |
| 2026-12-03 | 2.1 Browser environment | `createBrowserEnvironment()`, the only module that reads browser globals. | None. |
| 2026-12-03 | 2.2 Environment test | Shape check, null-slot filtering, scheduler cancel. | None. |
| 2026-12-03 | 2.3 Test helpers | Fakes (clock, event targets, scheduler, gamepad provider, switch element), raw-event generators, and a `createHubRig` that drives a hub from raw events. | None. |
| 2026-12-03 | 3.1 Keyboard source | Matches by `event.code`, `preventDefault` on every configured key event including repeats, ignores editable targets, flushes an `up` on a config or mode change. | **Design change:** the source tracks one key in progress and ignores a second key while one is down. Without that, in two-switch mode F down, J down (dropped by the hub), then F up left the hub's press stuck, because the source only remembered J. Added `reset()` so the hub can clear a source after a forced release. |
| 2026-12-03 | 3.2 Keyboard examples | jsdom `KeyboardEvent` tests on `window`. | None. |
| 2026-12-03 | 3.3 to 3.5 Keyboard properties | `preventDefault` discipline, flush on reconfiguration, duplicate-key rejection. | No counter-example. |
| 2026-12-03 | 4.1 Pointer source | Capture-phase listeners on the window target, pointer capture with a swallowed throw, one pointer at a time, `onPointerCancel` callback. | None. |
| 2026-12-03 | 4.2 `switchTargetProps` | Helper plus `[data-switch-target]` rules in `theme.css`. | None. |
| 2026-12-03 | 4.3 Pointer examples | jsdom `PointerEvent` tests. | jsdom 31 has `PointerEvent`; `setPointerCapture` is not implemented, so tests assign a mock on the element. |
| 2026-12-03 | 4.4 to 4.7 Pointer properties | Capture and `preventDefault`, `switchId` resolution, second-pointer rejection, pointer type and mouse button. | No counter-example. |
| 2026-12-03 | 5.1 Gamepad source | One frame callback re-registered before polling, per-gamepad baseline, one press at a time, `reset()`, config validation (indices of 0 or more). | **Choices the spec leaves open:** a gamepad seen for the first time in a frame is baseline only, so a button held at connection never fires. In two-switch mode a button in neither list is ignored, so two-switch gamepad input needs `dotButtons` and `dashButtons` set. |
| 2026-12-03 | 5.2 Gamepad examples | Fake scheduler and provider. | One test failed on my first draft: replacing button 1 with button 3 released button 1, so an `up` was correct. The test was wrong, the code was right; fixed the test. |
| 2026-12-03 | 5.3 to 5.7 Gamepad properties | Whitelist, `switchId` mapping, alternation with the press ending on release of the starting button, disconnect, held-at-connection. | No counter-example. |
| 2026-12-03 | 6 Checkpoint: sources | `npm run check` passed. | None. |
| 2026-12-03 | 7.1 to 7.3 Hub | `push` funnel with single flight and timestamp clamp, forced release on blur and tab hide, pointer-cancel cause, first source, enabled sources, mode and config changes, `stop` flush. | **Design changes:** `createSwitchHub` does not start the sources; `start()` does, so tests control when listeners attach. A forced release also calls `reset()` on every source, and a blur or tab hide resets them even with no press in flight, so a key whose `keyup` was lost never blocks later presses. The hub records `pointer-cancel` only when the press in flight is a pointer press. |
| 2026-12-03 | 7.4 Hub examples | Second down across sources, blur, tab hide, pointer cancel, lost keyup, first source, enabled sources, mode change, invalid config, `stop`. | None. |
| 2026-12-03 | 7.5 Property 1 | Well-formed stream over random enabled subsets and raw events. | No counter-example. Mutation check: removing the single-flight guard fails it. |
| 2026-12-03 | 7.6 Property 2 | No stuck press after blur, tab hide and pointer cancel, with the release cause. | No counter-example. **Task text corrected in the test:** the task says no press is in flight after any `pointercancel`, but a cancel for another pointer, or while a key holds the press, must not end it. The test asserts the ending only when the press in flight is that pointer's. Blur and tab hide are unconditional. Mutation check: removing the blur listener fails it. |
| 2026-12-03 | 7.7 Property 3 | Auto-repeat immunity: output with repeats inserted equals output without, timestamps included. | No counter-example. Mutation check: dropping the `repeat` test in the keyboard source fails it, and Property 1 does not. |
| 2026-12-03 | 7.8 Property 4 | Single flight: `downs - ups` is 0 or 1 after every event. | No counter-example. |
| 2026-12-03 | 7.9 Property 5 | Disabled sources are silent, with direct blink pushes and enabled-set changes mixed in. | No counter-example. The first version passed even with the flush on disable removed, so I added a check that no press stays in flight for a disabled source. The timestamp clamp cannot be observed through the rig, because every source reads one monotonic clock; `hub.test.ts` covers it with out-of-order `push` calls. |
| 2026-12-03 | 7.10 First-source property | First source equals the source of the first emitted down, notified once, null after reset. | No counter-example. |
| 2026-12-03 | 7.11 Enabled-sources property | Round trip, defensive copy, one notification per change. | No counter-example. |
| 2026-12-03 | 8.1 Public API | `index.ts` exports every type and factory named in the design, plus `BrowserEnvironment` and `SwitchHubEnvironment`. | None. |
| 2026-12-03 | 8.2 Source scan | `browser-environment.test.ts` scans module text for banned globals and imports outside `./`. | No `@types/node` in the project and `import.meta.url` is not a file URL under jsdom, so the scan reads sources with `import.meta.glob` and `?raw`. Comments and string literals are stripped first. |
| 2026-12-03 | 9.1 Docs | README `src/` entry for `input/` updated. No new dependency, so `NOTICE.md` is unchanged. | None. |
| 2026-12-03 | 10 Final checkpoint | `npm run check` passes: 222 tests (103 new in `src/input/`), 19 property tests there; the input tests also passed 8 further runs with fresh seeds. | `tests/e2e/welcome.spec.ts` is untouched. The task-execution helper would not start (it needed a task status update I cannot make), so I implemented the tasks directly. |
| 2026-12-03 | 11.1 Two-switch gamepad defaults | `defaultGamepadConfig` is now `{ dotButtons: [0], dashButtons: [1] }` with no `buttons` list; a config that leaves a list out falls back to it, an explicit empty list maps nothing. Requirements 5.6 and 9.5 updated. | The mapping property assumed an absent list maps nothing, so it now expects the defaults. One new example used button 5, but the fake gamepad has four buttons, so the press never appeared; the test was wrong, not the code. |
| 2026-12-03 | 11.2 Editable targets | In `keyboard-source.ts` a `keyup` that releases the press in flight emits `up` wherever the target is, with no `preventDefault` on an editable target. A `keydown` in an editable element is still ignored. Requirement 3.12 updated. | The `preventDefault` property fired independent events and expected silence from every editable one, so it now allows an editable `keyup` to end a press in flight and nothing else. Before the fix a press that started in the page and was released in a focused text field stayed stuck until blur. |
| 2026-12-03 | 11.3 Checkpoint | `npm run check` passes. | None. |

## Hooks and the switch-auditor agent

Added 2026-12-03, after the engine and the input layer, so they run for the rest of the build. Hooks live in `.kiro/hooks/` (schema `v1`, trigger names from the Kiro hooks reference: `PostFileSave`, `PostFileCreate`, `Stop`, `PostTaskExec`). Each is small and has one reason to exist.

| File | Trigger | Why it exists |
|---|---|---|
| `engine-guard.json` | `PostFileSave` on non-test TypeScript in `src/engine`, `src/input` and `src/compose` | The engine must never be wrong. Running only the related tests after each save finds a broken property while the change is fresh, and the fast-check counter-example goes straight to the agent. Test files and `test-helpers.ts` are skipped, since the test run itself covers them. Timeout 120 s. |
| `offline-guard.json` | `PostFileSave` on `src/**/*.ts` and `*.tsx` | Enforces "no network at runtime" from `tech.md`. `tools/hooks/offline-guard.mjs` fails with the file and line for `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `sendBeacon` and imports from http or https URLs. It ignores comments and strings. Tested in `tools/hooks/offline-guard.test.ts`. |
| `one-switch-review.json` | `PostFileCreate` on `src/ui/**/*.tsx` | The one-switch rule wins every argument, and a new component is where it is most easily broken. The prompt checks scan order, pointer-only or keyboard-only interaction, press feedback, text labels and long hold going back, then fixes what it finds. |
| `check-on-stop.json` | `Stop` | Runs `npm run check` at the end of every turn so a typecheck, lint or test failure is fixed before the turn ends. Timeout 300 s. |
| `build-log.json` | `PostTaskExec` | Appends one row to this file for each completed task, so findings such as counter-examples are recorded when they happen and not reconstructed later. |

`.kiro/agents/switch-auditor.json` is a custom agent that audits the running app as a one-switch operator would, using Space key down and up only, and reports numbered findings. It exists because the end-to-end tests check flows that someone already thought of, while the auditor looks for the places where a flow needs something other than the switch. It cannot edit source: it has no `write` tool, `fs_write` is denied for every path, shell is limited to starting the dev server and read-only commands, and the Playwright tools that can run arbitrary Node code or upload files are excluded and denied. It has not been run yet.

Decisions and limits:
- Command hooks read the saved file from the `{{filePath}}` template variable. The reference documents it for file triggers; it was not tested inside a live Kiro session here, only by running the same command by hand.
- Hook matchers avoid look-ahead, so the test-file exclusion in `engine-guard` is a `case` in the command and not part of the regular expression.
- The offline guard is a scanner and not a parser. It does not recognise regular-expression literals and misses `globalThis["fetch"]`.
- The auditor presses Space with synthetic `KeyboardEvent`s dispatched in the page, because the Playwright tool that could hold a key (`browser_run_code_unsafe`) can also write files and is excluded. The events are not trusted, which the auditor reports once.

## compose-screen spec (`.kiro/specs/compose-screen/tasks.md`)

| Date | Task | What changed | Surprises and findings |
|---|---|---|---|
| 2026-12-03 | 1.1 Dependency | Added dev dependencies `@testing-library/react` and `@testing-library/dom` (MIT). | The task runner could not be dispatched, so tasks were done directly. |
| 2026-12-03 | 1.2 Shared types | Composer, speech and state types. Tape element entries carry `position` so a view can group them. | Removed the unused `SpeechInterface` stub from `speech/types.ts` and its reference in `state/types.ts`. |
| 2026-12-03 | 2.1-2.2 Composer | `composerReduce`, `sentenceCase`, unit tests. | Sentence case clears its "capitalise next" flag only on a letter, so "Hi. 5 apples" becomes "Hi. 5 Apples". |
| 2026-12-03 | 2.3-2.15 Composer properties | Properties 1 to 13 in five files, with an independent oracle for sentence case. | No counter-example found. Delete-word keeps the space before the removed word, as Property 6 states. |
| 2026-12-03 | 3.1-3.2 Chunking | `chunkForSpeech` and Property 14. | Property 14 as written cannot hold for a single word longer than the limit. The property generates words of 12 characters or fewer with limit 12 or more; a unit test covers the forced cut. |
| 2026-12-03 | 3.3-3.7 Speaker and sound | Speaker, fake speaker, Sound_Service (620 Hz sidetone, 5 ms envelope, sounder click and clack, four cues). | Sidetone release sets the gain to full level first, so releasing inside the 5 ms attack can step slightly. |
| 2026-12-03 | 4 Settings store | Zustand persist store under `sounder:v1:compose-settings`, `sanitiseSettings`, Property 15. | Corrupted JSON is swallowed by Zustand's hydrate, so defaults stay. The React hook lives in the controller, not `src/state`, to keep state free of React. |
| 2026-12-03 | 6 UI helpers | Hold meter geometry, tape window, tree paths, menu registry, Properties 16 to 19. | Command codes are found by decoding all sequences up to 9 elements, since `encode` does not know commands. |
| 2026-12-03 | 7 Controller | `createComposeController` (plain TypeScript) and `useComposeController` hook, with fakes. | The keyer commits a pending sequence before a long hold, so that letter is kept, not discarded (Requirement 10.6 says discard). The menu opens on the long hold's own `up`, so no later `up` needs ignoring. |
| 2026-12-03 | 8 Components | Key, hold meter, pause ring, tape, tree, menu, message, log, status line, screen, CSS. | Axe flagged `label-content-name-mismatch` on the key; fixed by letting its visible text be its name. The tape ages entries on the next frame, not on a timer, to keep the app idle. |
| 2026-12-03 | 9 App wiring | App shell, services, Welcome as a pointer target, App and layering tests. | A controller ignores an `up` whose `down` it never saw, which is how the Welcome press is not keyed. |
| 2026-12-03 | 11 End-to-end | Five Playwright specs on Space only with `page.clock`, fake speech, axe on closed and open menu. | Axe needs real timers, so those tests call `clock.resume()` first. |
| 2026-12-03 | 12 Docs | README updated. | None. |
