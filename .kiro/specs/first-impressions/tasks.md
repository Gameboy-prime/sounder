# Implementation Plan: First impressions

## Overview

This plan carries out `design.md` in the order the user asked for. It starts with the end-to-end slowdown (Requirement 1), measured before any file changes. Part A follows: the shared wake helper and the `structure.md` edit, the Welcome demonstration, the Tour, the new Welcome choices and "How it works", then the hints and the hint store. Part B comes next, with the shared desktop grid first because every later layout fix sits inside it, then the Compose left column, the tree, the tape, the scan highlight, the header rule, Learn, the number editor, the lamp light and the reveal. The plan ends with the end-to-end flows, the visual review loop, the README and a final checkpoint. The code is TypeScript and React, as in the design.

Rules that apply to every task:

- **One switch.** Every new screen and component states its switch path and scan order in its header comment (Requirement 2.1, 2.2).
- **Shape.** New screens are a pure navigator or timeline plus a thin connector on `createSwitchPresses`, `createEmitter`, `createAnnouncer` and `scanGesture`, with no per-screen copy of shared logic (Requirement 2.3). Time comes only from the injected clock and scheduler (Requirement 2.6). No runtime dependency and no network request (Requirement 2.7).
- **Tests are never weakened.** An existing Assertion changes only where it describes the first-run path or a layout defect this spec replaces (Decision 6). Each such change is noted with its reason for the Build_Log.
- **Build_Log.** Requirement 1 tasks write their measurements to `docs/build-log.md` as they go. In Parts A and B, each task keeps its notes (what changed, any changed Assertion and why), and the checkpoint closing the group writes one row per task. This keeps parallel tasks from editing the same file.
- **File tools only.** Create and edit files with the write and str_replace tools, never shell redirection, so the file hooks run.
- **Small commits.** One logical change per commit with an imperative message, for example "Add tour navigator" or "Draw scan highlight as an inset ring". Committing is left to the person running the tasks.
- **Knip stays clean** with no new ignore (Requirement 2.9).

## Tasks

- [x] 1. Investigate and fix the end-to-end slowdown (Requirement 1)
  - [x] 1.1 Record the baseline before changing any file
    - On a quiet machine, run `npm run test:e2e` and record the total duration, the passed, skipped and failed counts, and the machine load
    - Run the Compose "message and log" axe tests in `tests/e2e/compose-design.spec.ts` (mobile-chrome 390 by 844, chromium 1280 by 800) in the full parallel run and alone, and record each duration
    - Record the 5.7 minute pre-code-health reference and the 8.7 minute figure from the request
    - Write the row to `docs/build-log.md`. This is the first file the spec changes; commit it alone ("Record first-impressions e2e baseline")
    - _Requirements: 1.1, 1.2, 1.9_
  - [x] 1.2 Compare per-test durations before and after code-health
    - Run the suite with `--reporter=json` at the commit before the code-health spec and at the current commit, on the same machine and settings, in a separate worktree so the working tree stays untouched
    - Record in the Build_Log the tests whose duration grew the most
    - _Requirements: 1.3_
  - [x] 1.3 Check the candidate causes and record the findings
    - Frame scheduling in `src/ui/shared/switch-presses.ts`: count frames requested by Compose after the last up with nothing pending, at 390 by 844 and 1280 by 800
    - Announcer and live-region updates: check that each `getSnapshot` returns a stable object while idle
    - The Wake_Helper in `tests/e2e/helpers/switch.ts` and the `axe()` helper in `compose-design.spec.ts`, including the effect of `page.clock.resume()`
    - Record each finding in the Build_Log before any fix
    - _Requirements: 1.4_
  - [x] 1.4 Fix the cause once, in the app or in the shared helper
    - If app code works while the switch is up and nothing is pending, remove that work in `createSwitchPresses` or in the offending connector's `wantsFrames`, and add a unit test that `scheduler.pending` is 0 and `scheduler.requested` stops growing after the last up
    - If the cause is in a shared test helper, fix it once in that helper, not in each test
    - _Requirements: 1.5, 1.6_
  - [x] 1.5 Make the "message and log" axe tests pass reliably in the full parallel run
    - They pass within the default 30 s timeout in a full parallel `npm run test:e2e`
    - Only for a measured, irreducible cost, keep a longer timeout or `test.slow()` with a comment giving the measured duration and the reason, and record the measurement in the Build_Log
    - _Requirements: 1.7, 1.8_
  - [x] 1.6 Record the duration after the fix
    - Run the full `npm run test:e2e` again and record its duration, counts and machine load beside the baseline and the 5.7 minute reference
    - _Requirements: 1.9_
  - [x] 1.7 Checkpoint: run `npm run check` and `npm run test:e2e`
    - Ensure all tests pass, ask the user if questions arise.

- [x] 2. Prepare the first-run path for tests and steering
  - [x] 2.1 Update the shared wake helper for the new first-run path
    - In `tests/e2e/helpers/switch.ts`, make `wake()` tap once, then, while the Tour is visible, hold to skip to the Welcome choices, then tap until "Start talking" is highlighted (found by its label, not its position) and hold to choose it
    - It keeps working on today's path (no Tour, "Start talking" first), so it can land before the routing changes in task 5.2
    - Existing specs that only need Compose change through this one helper
    - _Requirements: 21.9_
  - [x] 2.2 Add the `tour` screen value and the `src/ui/tour/` folder to `structure.md`
    - Edit only the Screens list and the `ui/` folder list
    - _Requirements: 23.5_

- [x] 3. The Welcome demonstration and prompt
  - [x] 3.1 Add the demonstration timeline in `src/ui/shared/demo-timeline.ts`
    - Declare `SceneFrame` and `Timeline`; implement `createDemoTimeline()` from keyframes: four taps print four dots and H, a pause, two taps print two dots and I, then "Hi" shown as spoken, then the rest on `completedFrame`
    - Space keyframes so no field changes more than three times a second; pure, no clock reads
    - _Requirements: 3.3, 3.4, 3.8, 3.10, 3.11, 2.4, 2.6_
  - [x] 3.2 Write property test for the scene rest and loop
    - **Property 9: Scenes rest on a complete frame and loop**
    - In `src/ui/shared/demo-timeline.property.test.ts`, fast-check, at least 100 runs, tagged `Feature: first-impressions, Property 9`
    - **Validates: Requirements 3.3, 3.4**
  - [x] 3.3 Write property test for the change rate of the demonstration
    - **Property 10: Scenes change no field more than three times a second**
    - Same file as 3.2, over every one-second window
    - **Validates: Requirements 3.8, 6.12**
  - [x] 3.4 Add keyboard detection and the Welcome prompt text
    - `src/ui/shared/keyboard-detection.ts`: `hasPhysicalKeyboard()` assumes a keyboard unless the device is touch-only (`navigator.maxTouchPoints > 0`, `(pointer: coarse)` and no `(hover: hover)`), with the reasoning in its header comment; no network, no permission
    - A pure `welcomePrompt(hasKeyboard, primaryKeyName)` giving "Press the space bar, or press the brass key", the configured key name in place of "the space bar" when the primary key is not Space, or "Press the brass key"
    - _Requirements: 4.1, 4.2, 4.3_
  - [x]* 3.5 Write unit tests for the prompt text and keyboard detection
    - Space, another primary key, no keyboard; each detection branch with a faked `matchMedia` and `maxTouchPoints`
    - _Requirements: 4.1, 4.2, 4.3_
  - [x] 3.6 Add the Welcome connector in `src/ui/shared/welcome-controller.ts`
    - Built on `createSwitchPresses` and `createEmitter`; snapshot `{ frame, activeSource, pressStartedAt, now }`
    - Under reduced motion, hold `completedFrame` and request no frames; otherwise compute `frameAt(now - startedAt)` on each frame
    - The Wake_Press down stops the scene (frames stop, the frame freezes) and publishes at once; the up emits `onWake`; the press is never keyed; an interrupt keeps the scene stopped
    - The scene is given no speaker and never calls sound or speech
    - _Requirements: 3.7, 3.9, 3.10, 3.11, 3.12, 2.3, 2.6, 2.10_
  - [x] 3.7 Write property test for an idle Welcome screen
    - **Property 11: An idle screen holds no frame**
    - In `src/ui/shared/welcome-controller.property.test.ts`, over downs, ups and frames with non-decreasing timestamps
    - **Validates: Requirements 1.5, 2.10, 3.9**
  - [x] 3.8 Write property test for Welcome press feedback
    - **Property 12: Every press gives feedback within one frame**
    - Same file as 3.7: a down publishes a snapshot with `pressStartedAt` set before the handler returns
    - **Validates: Requirements 2.10, 10.13**
  - [x] 3.9 Rewrite `WelcomeScreen.tsx` over the connector and wire it in `App.tsx`
    - Add a `useWelcomeController` hook like `useScanScreen`; replace `useWelcomePress` with the connector's `onWake`, routing as today until task 5.2
    - Top to bottom: wordmark in Fraunces, story lines, the Demonstration (real `Tape`, `MessageLine` and `BrassKey` at a small size, visible "Demonstration" caption, accessible name "Demonstration: four taps and two taps write HI, and Sounder says it"), the Welcome_Prompt, and the real `BrassKey` in the Compose Key_Box
    - The prompt replaces "Press any key, tap or click to begin"; the whole viewport stays one switch target
    - Update the header comment (it no longer says nothing moves) with the switch path
    - _Requirements: 3.1, 3.2, 3.5, 3.6, 3.12, 4.4, 5.1, 5.7, 2.2_
  - [x]* 3.10 Write unit tests for the Welcome screen
    - Render order, caption and accessible name, the still complete frame under reduced motion, the scene stopping on the Wake_Press down
    - _Requirements: 3.1, 3.5, 3.6, 3.9, 3.10, 5.1_

- [x] 4. The Tour: navigator, illustrations, connector and screen
  - [x] 4.1 Add the Tour navigator in `src/ui/tour/tour-nav.ts`
    - `TourMode`, `TourState`, `TourGesture`, `TourExit`, `TourResult`, `FIRST_CARD`, `LAST_CARD`, `tourStart`, `tourReduce` as in the design
    - next: forward one card, or leave on the last (`choices` in first-run, `compose` in replay); skip: `choices` or `compose`; back: previous card, or `welcome` / `compose` on the first; `announce` carries the new card's headline and lines
    - Imports nothing from React, the DOM, `src/speech`, `src/state` or `src/app`
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.7, 9.3, 2.4_
  - [x] 4.2 Write property test for the way back and the way out
    - **Property 1: The tour always offers a way back and a way out**
    - In `src/ui/tour/tour-nav.property.test.ts`, at least 100 runs
    - **Validates: Requirements 7.3, 7.4, 7.5, 9.3, 20.1**
  - [x] 4.3 Write property test for a tap moving one card
    - **Property 2: A tap moves forward by exactly one card or leaves**
    - Same file as 4.2
    - **Validates: Requirements 7.1, 7.2, 20.2**
  - [x] 4.4 Write property test for a hold in the first-run tour
    - **Property 3: A hold in the first-run tour reaches the welcome choices**
    - Same file as 4.2
    - **Validates: Requirements 7.3, 20.3**
  - [x] 4.5 Write property test for the card range
    - **Property 4: The tour card index stays in range**
    - Same file as 4.2
    - **Validates: Requirements 7.9, 20.4**
  - [x] 4.6 Add the four illustrations in `src/ui/tour/illustrations.ts`
    - Pure timelines or still frames with the `Timeline` contract: card 1 the key with the named switches, card 2 the hold meter filling past dot into dash and the tree paths to E and T, card 3 four dots, H and one suggestion, card 4 the action menu with Speak highlighted and the spoken line
    - Extend `SceneFrame` only as far as these need (tree path, suggestion, menu highlight)
    - _Requirements: 6.3, 6.5, 6.7, 6.10, 6.11, 6.12_
  - [x] 4.7 Write property test for the illustrations' rest and loop
    - **Property 9: Scenes rest on a complete frame and loop**
    - In `src/ui/tour/illustrations.property.test.ts`, over all four illustrations
    - **Validates: Requirements 3.3, 3.4**
  - [x] 4.8 Write property test for the illustrations' change rate
    - **Property 10: Scenes change no field more than three times a second**
    - Same file as 4.7
    - **Validates: Requirements 3.8, 6.12**
  - [x] 4.9 Add the Tour connector in `src/ui/tour/tour-controller.ts`
    - Built on `createSwitchPresses`, `createEmitter`, `createAnnouncer` and `scanGesture` (tap to next, hold to skip, long hold to back; two-switch mode through `scanGesture`)
    - Announce each new card once; emit `onExit`; play the current card's illustration from the clock only until it reaches its completed frame, then request no frames; still frames under reduced motion
    - Header comment with the switch path; the brass key has no scan position
    - _Requirements: 2.3, 2.6, 6.12, 6.14, 7.7, 7.8, 7.9, 2.2_
  - [x] 4.10 Write property test for an idle Tour
    - **Property 11: An idle screen holds no frame**
    - In `src/ui/tour/tour-controller.property.test.ts`
    - **Validates: Requirements 1.5, 2.10, 3.9**
  - [x] 4.11 Write property test for Tour press feedback
    - **Property 12: Every press gives feedback within one frame**
    - Same file as 4.10
    - **Validates: Requirements 2.10, 10.13**
  - [x] 4.12 Extend `src/compose/layering.test.ts` to the new modules
    - Scan `tour-controller.ts` with the other controllers; check that `tour-nav.ts`, `demo-timeline.ts`, `illustrations.ts` and `hint-sequence.ts` (when present) import nothing from React, the DOM, `src/speech`, `src/state` or `src/app`, and that new modules call no `Date.now`, `performance.now`, `setTimeout` or `requestAnimationFrame`
    - Leave every existing rule exactly as it is
    - _Requirements: 2.4, 2.5, 2.6_
  - [x] 4.13 Add `TourScreen.tsx`, the card and progress components and `tour.css`
    - Inside `SwitchScreenFrame`, title "How Sounder works", one card at a time with headline, lines and the illustration (real components at a small size, visible "Demonstration" caption, no sound or speech)
    - Card copy with the approved meanings; card 4 names the hold meter's Menu zone ("hold until the meter reaches Menu") rather than a number
    - Tour_Progress: four marks in the design language, current filled, `aria-label` "N of 4"
    - Hold meter zones labelled Next, Skip and Back
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8, 6.9, 6.10, 6.11, 6.13, 6.15, 7.6, 7.9, 2.11_
  - [x]* 4.14 Write unit tests for the Tour screen
    - Each card's headline and lines, the progress label, the zone labels, the card 4 Menu-zone wording
    - _Requirements: 6.1, 6.9, 6.13, 7.6_

- [x] 5. Welcome choices, routing and "How it works"
  - [x] 5.1 Give `WelcomeChoices.tsx` its four cards
    - "Try it: a one-minute guide", "Start talking", "Show the tour again", "Back", each with one short line, first item highlighted first; report the chosen id
    - Tap to next with wrap, hold to choose, long hold as Back
    - _Requirements: 8.1, 8.2, 8.7_
  - [x] 5.2 Add the `tour` screen value and the first-run and replay routing in `App.tsx` and `screen-deps.ts`
    - Add `tour` to `Screen` and a `tourMode`; a New_Device's Wake_Press shows the first-run Tour at card 0; exits go to the choices, or back to Welcome with the demonstration restarting
    - Choices: guide stores "learn" and opens the Learn guide at its first step; "Start talking" stores "start" and opens Compose; "Show the tour again" shows card 0 and stores nothing; Back or long hold shows the last card
    - A Returning_Device's Wake_Press opens Compose with no Tour and no choices; the stored key and shape stay `sounder:v1:welcome`, `{ version: 1, chosen }`
    - Replay: navigate `tour` shows the Tour in replay mode at card 0; its exits return to Compose on the same session with message and log unchanged; the stored choice is not touched
    - Update the `App.test.tsx` Assertions on the old choice labels and order, noting each change and its reason
    - _Requirements: 7.2, 7.3, 7.5, 8.3, 8.4, 8.5, 8.6, 8.8, 8.9, 9.2, 9.3, 9.4, 9.6, 2.12_
  - [x] 5.3 Add "How it works" to the More list
    - In `menu-registry.ts`, the item before "Learn" calling `navigate("tour")`, with Settings, Learn and About reordered after it; `NavigationTarget` gains `"tour"`
    - _Requirements: 9.1, 9.2_
  - [x]* 5.4 Write unit tests for the routing and the More list
    - Each choice outcome, Returning_Device straight to Compose, replay returning with the message unchanged, More list order
    - _Requirements: 8.3, 8.4, 8.5, 8.6, 8.8, 9.1, 9.4, 9.6_
  - [x] 5.5 Bring the existing end-to-end specs onto the new first-run path
    - Confirm `wake()` from task 2.1 reaches Compose through Demonstration, Tour and choices; update `learn-guide.spec.ts` and `welcome.spec.ts` Assertions on the old choices only, noting each change and its reason
    - _Requirements: 21.9, 2.12_
  - [x] 5.6 Checkpoint: run `npm run check` and `npm run test:e2e`, then write the Build_Log rows for groups 2 to 5
    - Ensure all tests pass, ask the user if questions arise.

- [x] 6. First-session hints and the hint store
  - [x] 6.1 Add the hint sequence in `src/ui/compose/hint-sequence.ts`
    - `HintId`, `HintRecord`, `ALL_DONE`, `NONE_DONE`, `ComposeHintEvent`, `HintState`, `HintStep`, `hintStart`, `hintReduce`, `hintText`
    - Priority letter, word, suggestions, phrases; at most one shown; showing announces once and does not mark done; endings as Decision 3 and the design; `message-spoken` marks letter, word and suggestions done; never a timer
    - Texts as Requirement 10.1, with the word hint naming the Menu zone: "Hold until the meter reaches Menu to open the menu, then choose Speak"
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 10.8, 10.12, 2.4_
  - [x] 6.2 Write property test for the hint sequence
    - **Property 5: The hint sequence never repeats or over-shows**
    - In `src/ui/compose/hint-sequence.property.test.ts`, at least 100 runs
    - **Validates: Requirements 10.6, 10.7, 10.8, 20.5, 20.6**
  - [x] 6.3 Add the hint store in `src/state/hint-store.ts`
    - `createHintStore(storage?)` over `createValueStore`, key `sounder:v1:hints`, shape `{ version: 1, done: HintId[] }`, `empty` is `ALL_DONE`; `get`, `markDone`, `clear`, `persistence`
    - `parse` keeps only known ids and never throws; each fallback catch has a one-line reason
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5_
  - [x] 6.4 Write property test for the hint store round trip
    - **Property 6: The hint store round-trips valid records**
    - In `src/state/hint-store.property.test.ts`
    - **Validates: Requirements 11.1, 20.8**
  - [x] 6.5 Write property test for the hint store migration
    - **Property 7: The hint store migrates any earlier value**
    - Same file as 6.4, over arbitrary JSON and damaged text
    - **Validates: Requirements 11.2, 20.7**
  - [x] 6.6 Write property test for newer hint data
    - **Property 8: Newer hint data is never overwritten**
    - Same file as 6.4
    - **Validates: Requirements 11.3, 11.4**
  - [x] 6.7 Seed, reset and replay the hint record in the app
    - When a brand-new operator first stores a Welcome choice, write `NONE_DONE`; a Returning_Device with no record reads `ALL_DONE`
    - "How it works" marks every hint not done; `resetEverything` in `screen-deps.ts` clears the hint store
    - Pass the hint store to the Compose controller deps
    - _Requirements: 9.5, 11.5, 11.6_
  - [x] 6.8 Feed the hint sequence from the Compose controller
    - Seed `HintState` from the store; feed letter committed, first word space, first non-empty suggestions, menu opened, navigate to phrases and message spoken from events the controller already detects, with no new work in the down handler
    - Persist each `done` list through `markDone`; put the shown hint in the snapshot; announce a newly shown hint once, joined to the latest press or announcement
    - _Requirements: 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 10.11, 10.13_
  - [x] 6.9 Show the hint in `StatusLine.tsx`
    - Optional `hint` on a second line inside the status region; the press, zone or announcement text stays on the first line; the existing notice wins for its one press
    - Reserve the two lines so Compose does not scroll at 360 by 640; never a pop-up, never covering another element
    - _Requirements: 10.9, 10.10, 10.12, 10.14_
  - [x]* 6.10 Write unit tests for hints in Compose
    - Driven by switch presses: each hint appears on its trigger and clears on its action, the press text stays visible beside a hint, the one-time announcement
    - _Requirements: 10.2, 10.3, 10.4, 10.5, 10.6, 10.10, 10.11_
  - [x] 6.11 Checkpoint: run `npm run check`, then write the Build_Log rows for group 6
    - Ensure all tests pass, ask the user if questions arise.

- [x] 7. The shared desktop grid and the Compose left column
  - [x] 7.1 Declare the desktop grid once in `src/ui/shared/desktop-layout.css`
    - Add `--desktop-breakpoint`, `--key-column-width` and `--content-max` to `src/ui/theme.css`
    - From the breakpoint, content in the left column capped at `--content-max`, and a right column holding hold meter, status text and brass key in Compose's order and position, with the key at `clamp(280px, 36dvh, 340px)`
    - Lift the controls block out of `SwitchScreenFrame` and out of `compose.css` into this rule; Compose, Phrases and every `SwitchScreenFrame` screen (Settings, Learn, About, Welcome choices, Tour) opt in
    - Below the breakpoint, every screen keeps its phone layout with the key at the bottom
    - _Requirements: 12.1, 12.2, 12.3, 12.5, 12.7, 12.8_
  - [x] 7.2 Put the Welcome screen and the Tour on the grid without page scroll
    - Welcome content and the Tour card fill the left column; Learn's target letter, Target_Code and tree and the Tour illustrations fill it at a readable size, with fourth-row tree letters at least 14 px
    - The page does not scroll on Compose, Welcome or the Tour at the Desktop_Sizes
    - _Requirements: 12.1, 12.4, 12.6_
  - [x] 7.3 Lay out the Compose left column as a conversation
    - The log fills the space above the message, newest at the bottom, scrolling inside its own box; `ConversationLog` keeps the newest entry in view by program and shows more than three entries on desktop; phone behaviour unchanged
    - Older entries step down by size and weight, not opacity, keeping 7:1 contrast in every theme
    - The message box at the bottom at a set height with the suggestion strip directly under it, its bottom edge aligned with the Key_Box bottom within 2 px, message text at least 40 px
    - _Requirements: 13.1, 13.2, 13.3, 13.4, 13.5, 13.6, 13.7_
  - [x]* 7.4 Write unit tests for the conversation log
    - The newest entry is scrolled into view when an entry is added; the three newest on the phone layout
    - _Requirements: 13.2, 13.3_

- [x] 8. The tree, tape, highlight, headers, Learn, number editor and Welcome light
  - [x] 8.1 Make the Morse tree readable on phones
    - `MIN_FONT_SIZE` 11 and adjusted `REFERENCE_RADII` so fourth-row letters reach 11 px at 390 px wide; the tree spans the content column
    - Deep_Level drawn inside the tree's area with no height reserved until the sequence passes four Elements; keep a clear band for the Tree_Legend; letters keep 4.5:1 against their node
    - Refine the existing "one height per width" property to "one height per width and depth class", as the design states; every other existing property stays unchanged
    - _Requirements: 14.1, 14.2, 14.3, 14.4, 14.5, 14.7_
  - [x] 8.2 Write property test for the tree's minimum letter size
    - **Property 13: The tree keeps every letter at the minimum size**
    - In `src/ui/compose/tree-layout.property.test.ts`, at least 100 runs over widths in range and keyed sequences
    - **Validates: Requirements 14.2, 14.4, 14.6, 14.7**
  - [x] 8.3 Slim the tape's head marker
    - Narrow notches top and bottom joined by a hairline so the strip reads as one; the empty text stays left of the head with no line crossing it; tape behaviour unchanged
    - _Requirements: 15.1, 15.2, 15.3, 15.4_
  - [x] 8.4 Draw the scan highlight as an inset ring
    - In `scan-list.css`, drop `scale(1.02)` and the card margin swap; draw the 4 px brass edge inside the box, keep the pointer mark, add a raised background
    - Same height for every item of one list kind, text vertically centred; used by Welcome choices, Settings, Phrases, the lesson list, About and the guide end
    - Update the `ScanList.tsx` header comment
    - _Requirements: 16.1, 16.2, 16.3, 16.4, 16.5, 16.6_
  - [x] 8.5 Update the scan-highlight lines in `design-language.md`
    - Edit only the Layout line and the Colour rule about the scan highlight to describe the inset ring and raised background
    - _Requirements: 16.7, 23.5_
  - [x] 8.6 Add one screen-label rule
    - A shared `screenLabel(title, context)` helper returning the eyebrow or null, never equal to the title ignoring case; `SwitchScreenFrame` uses it and drops the `?? "Settings"` fallback
    - Top Settings shows none, a Settings group shows "Settings", Learn while keying shows "Learn", the Welcome choices show "Using: <source>", the Tour shows its progress instead of a text label
    - _Requirements: 17.1, 17.2, 17.3_
  - [x] 8.7 Write unit tests for the screen-label rule
    - For every screen and every Settings view, the label follows the rule and differs from the title
    - _Requirements: 17.4_
  - [x] 8.8 Size Learn's code shapes from the letter
    - In `TargetCode.tsx` and `learn.css`, a `--cap-height` custom property; a dot about one third of the cap height, a dash three dots long, spacing in the Tape's proportion
    - _Requirements: 18.1, 18.2_
  - [x] 8.9 Make Learn's status one sentence
    - A pure `learnStatusSentence(target)` in `learn-views.ts` ("E is one dot. Tap once."), used for the status line, the live region and the spoken text in place of "Key E. E: dot"
    - The guide keeps its steps, other texts and switch path; update only the Learn Assertions on the old status text, noting each change and its reason
    - _Requirements: 18.3, 18.4, 18.5, 2.12_
  - [x]* 8.10 Write unit tests for the Learn status sentence
    - Several letters of different lengths and mixes, no repeated words
    - _Requirements: 18.3_
  - [x] 8.11 Group the number editor's content
    - In `settings.css` (and `NumberEditor.tsx` if a wrapper is needed), centre a content-sized group so the space below the zone preview is no larger than the gap between value and ruler at 390 by 844 and 1280 by 800; switch path and scan order unchanged
    - _Requirements: 19.1, 19.2, 19.3_
  - [x] 8.12 Add the Welcome lamp light and reveal
    - A token-based radial `.welcome-lamp` behind the content in Telegraph and Paper, hidden in High contrast; text keeps AA contrast over it
    - A sub-second CSS reveal on first load that still accepts the Wake_Press, and no reveal under reduced motion
    - _Requirements: 5.2, 5.3, 5.4, 5.5, 5.6, 5.8_
  - [x] 8.13 Checkpoint: run `npm run check`, then write the Build_Log rows for groups 7 and 8
    - Ensure all tests pass, ask the user if questions arise.

- [x] 9. End-to-end flows, axe and the layout check
  - [x] 9.1 Write the first-run flow in `tests/e2e/first-run.spec.ts`
    - Space keydown and keyup on Playwright's fake clock only: a new visitor sees the Demonstration, taps through all four cards, chooses "Try it: a one-minute guide" and reaches the first step of the Learn guide
    - _Requirements: 21.1, 21.2_
  - [x] 9.2 Write the hold-to-choices flow in `tests/e2e/tour-navigation.spec.ts`
    - A hold on the first card reaches the Welcome choices
    - _Requirements: 21.1, 21.3_
  - [x] 9.3 Write the returning-device flow in `tests/e2e/returning-device.spec.ts`
    - With a stored choice, the Wake_Press goes straight to Compose
    - _Requirements: 21.1, 21.4_
  - [x] 9.4 Write the "How it works" flow in `tests/e2e/how-it-works.spec.ts`
    - From the More list the Tour replays and returns to Compose with the message unchanged
    - _Requirements: 21.1, 21.5_
  - [x] 9.5 Write the hints flow in `tests/e2e/hints.spec.ts`
    - The hints appear in order; after the first spoken message only the Phrases hint may appear
    - _Requirements: 21.1, 21.6_
  - [x] 9.6 Write the axe checks in `tests/e2e/onboarding-a11y.spec.ts`
    - Colour-contrast axe on the Welcome screen, each Tour card and the Welcome choices, in Telegraph, High contrast and Paper, with no violations, run after the scene settles to its completed frame
    - _Requirements: 21.7, 5.8_
  - [x] 9.7 Write the layout check in `tests/e2e/desktop-layout.spec.ts`
    - At 1280 by 800, the Key_Box (`boundingBox()`) on every screen equals Compose's within 1 px; the page does not scroll on Compose, Welcome or the Tour
    - _Requirements: 21.8, 12.2, 12.6_
  - [x] 9.8 Checkpoint: run `npm run check` and `npm run test:e2e`, then write the Build_Log rows for group 9
    - Ensure all tests pass, ask the user if questions arise.

- [x] 10. Visual review loop with the Playwright MCP server
  - [x] 10.1 Run a visual review round
    - Capture the Welcome screen, each Tour card, the Welcome choices, Compose with a hint, Settings, a lesson and About at 390 by 844 and 1280 by 800 in Telegraph and 390 by 844 in High contrast and Paper, inspecting fewer images closely
    - Check every captured screen at 360 by 640 for overflow only
    - Critique each against `design-language.md`: one focal point, one spacing rhythm, aligned edges and baselines, nothing cramped or empty, the same instrument as Compose
    - Write one Build_Log note for the round with its findings
    - _Requirements: 22.1, 22.2, 22.3, 22.5_
  - [x] 10.2 Fix the findings and repeat until a round finds no problem
    - Fix each problem in code, run `npm run check`, run another round as in 10.1, and write one Build_Log note per round with its findings and changes
    - _Requirements: 22.4, 22.5_
  - [x] 10.3 Replace the screenshots and keep the README tables in sync
    - Add the Tour cards and the Compose hint to the screenshot specs, run `npm run screenshots` to replace the matching files in `docs/screenshots`
    - Make the README screenshot tables list exactly the files they show
    - _Requirements: 22.6, 22.7_

- [x] 11. Update the README
  - [x] 11.1 Describe the onboarding as built
    - "The first minute" covers the Demonstration, the Tour, the Welcome choices and the hints; the feature list names them and "How it works" with their modules; the storage section lists `sounder:v1:hints`
    - Describe only files and features that exist; `tools/repository-docs.test.ts` passes
    - _Requirements: 23.1, 23.2, 23.3, 11.7_

- [x] 12. Final verification
  - [x] 12.1 Run the final checks and record them
    - Run `npm run check` (including knip), `npm run test:e2e` and `npm run build` (bundle budget under 200 kB gzipped)
    - Compare with the task 1.1 baseline: no failed and no more skipped end-to-end tests; record final counts and the end-to-end duration in the Build_Log, with the rows for groups 10 to 12, and check every changed existing Assertion is listed
    - _Requirements: 2.8, 2.9, 2.12, 23.4, 24.2, 24.3_
  - [x] 12.2 Final checkpoint: `npm run check` and `npm run test:e2e` pass, then write the closing summary
    - Unit, property, perf and end-to-end test counts and the end-to-end duration before and after; what changed on Welcome, the Tour, the Welcome choices, Compose, Learn, Settings, Phrases and About; every point the implementer is unsure about
    - Ensure all tests pass, ask the user if questions arise.
    - _Requirements: 24.1, 24.4, 24.5, 24.6_

- [x] 13. Paper tape fixes after the final screenshots
  - [x] 13.1 Show a letter's marks and label together
    - In `tape-window.ts`, group the entries first and then keep a group only when its newest entry is inside the window, so a letter's marks and label appear and leave together; `Tape.tsx` draws the groups it is given
    - Replace Property 17 (the window kept single entries) with one over groups, and add a property: for any entries and any time, every visible group that has a label also has all the elements it was keyed with
    - _Requirements: 15.4_
  - [x] 13.2 Print the name of a command keyed as Morse
    - A keyed command adds a `command` tape entry; the tape prints its short name (for example "space", "speak") under its marks in the label style, taken from one shared command-name table that the menu labels and the status announcements also use
    - `layoutTape` takes each label's real width (measured in the browser) so a long label never overlaps its neighbours; extend Property 14 to labels of any width
    - _Requirements: 15.4_
  - [x] 13.3 Keep the print head's notches clear of the labels
    - Shorter notches and a label box that follows its font size, at every tape height (72, 64, 56 and the 48 px demonstration), without changing the tape's height; an end-to-end check measures the gap on Welcome, tour card 3 and Compose at 390 by 844 and 360 by 640
    - _Requirements: 15.2, 15.4_

## Notes

- Tasks marked with `*` are optional example tests. Every property test (Properties 1 to 13), the screen-label tests (8.7), the end-to-end flows, the axe checks, the layout check and the visual review are required, as the user asked.
- Properties 9 and 10 cover both the demonstration and the illustrations, so each has one test beside each timeline module. Properties 11 and 12 likewise have one test beside each connector.
- Task 2.1 makes the wake helper tolerant of both the current and the new first-run path, so it lands early and existing specs keep passing through tasks 3 to 5. Task 5.5 confirms it on the finished path.
- The shared desktop grid opens Part B. The Tour screen sits inside `SwitchScreenFrame`, so it gets the grid when task 7.1 lands and does not need the grid to be built first.
- Task 8.1 refines one existing tree property ("one height per width" becomes "one height per width and depth class") because the design removes the reserved deep rows. Record it in the Build_Log as a changed Assertion with that reason.
- A failing property test is a finding: keep its shrunk counter-example as a regression test.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2"] },
    { "id": 2, "tasks": ["1.3"] },
    { "id": 3, "tasks": ["1.4"] },
    { "id": 4, "tasks": ["1.5"] },
    { "id": 5, "tasks": ["1.6"] },
    { "id": 6, "tasks": ["1.7"] },
    { "id": 7, "tasks": ["2.1", "2.2", "3.1", "3.4"] },
    { "id": 8, "tasks": ["3.2", "3.5", "3.6"] },
    { "id": 9, "tasks": ["3.3", "3.7"] },
    { "id": 10, "tasks": ["3.8", "3.9"] },
    { "id": 11, "tasks": ["3.10", "4.1"] },
    { "id": 12, "tasks": ["4.2", "4.6"] },
    { "id": 13, "tasks": ["4.3", "4.7"] },
    { "id": 14, "tasks": ["4.4", "4.8", "4.9"] },
    { "id": 15, "tasks": ["4.5", "4.10"] },
    { "id": 16, "tasks": ["4.11", "4.12", "4.13"] },
    { "id": 17, "tasks": ["4.14", "5.1", "5.3"] },
    { "id": 18, "tasks": ["5.2"] },
    { "id": 19, "tasks": ["5.4", "5.5"] },
    { "id": 20, "tasks": ["5.6"] },
    { "id": 21, "tasks": ["6.1", "6.3"] },
    { "id": 22, "tasks": ["6.2", "6.4"] },
    { "id": 23, "tasks": ["6.5", "6.7"] },
    { "id": 24, "tasks": ["6.6", "6.8"] },
    { "id": 25, "tasks": ["6.9"] },
    { "id": 26, "tasks": ["6.10"] },
    { "id": 27, "tasks": ["6.11"] },
    { "id": 28, "tasks": ["7.1"] },
    { "id": 29, "tasks": ["7.2", "7.3"] },
    { "id": 30, "tasks": ["7.4", "8.1", "8.4", "8.6", "8.8", "8.11"] },
    { "id": 31, "tasks": ["8.2", "8.3", "8.5", "8.7", "8.9", "8.12"] },
    { "id": 32, "tasks": ["8.10"] },
    { "id": 33, "tasks": ["8.13"] },
    { "id": 34, "tasks": ["9.1", "9.2", "9.3", "9.4", "9.5", "9.6", "9.7"] },
    { "id": 35, "tasks": ["9.8"] },
    { "id": 36, "tasks": ["10.1"] },
    { "id": 37, "tasks": ["10.2"] },
    { "id": 38, "tasks": ["10.3"] },
    { "id": 39, "tasks": ["11.1"] },
    { "id": 40, "tasks": ["12.1"] },
    { "id": 41, "tasks": ["12.2"] },
    { "id": 42, "tasks": ["13.1"] },
    { "id": 43, "tasks": ["13.2"] },
    { "id": 44, "tasks": ["13.3"] }
  ]
}
```
