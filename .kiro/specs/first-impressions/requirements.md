# Requirements Document

## Introduction

Someone opening Sounder for the first time does not understand what it is or how to use it. A person who watched it being built opened it and still did not understand the app. The judges are in the same position: they open the link on a laptop, most do not know Morse code, and they decide in the first thirty seconds.

This spec makes Sounder explain itself and fixes the layout problems a newcomer sees first. It has three parts, done in this order:

1. **Before Part A: the end-to-end slowdown.** After the code-health refactor the full end-to-end suite took 8.7 minutes instead of 5.7, and the axe checks for Compose "message and log" in `tests/e2e/compose-design.spec.ts` (mobile-chrome, 390 by 844 and 1280 by 800) hit the 30 s test timeout in the full run, although they pass when run alone.
2. **Part A: onboarding.** A self-playing demonstration on Welcome, a four-card tour ("How Sounder works"), new Welcome choices, a "How it works" item in More, and first-session hints in Compose.
3. **Part B: what a newcomer sees first.** The laptop and desktop layout of every screen, the Compose desktop left column, the Morse tree on phones, the paper tape, the scan highlight geometry, headers, the Learn code shapes and status line, the number editor, and the first impression of Welcome.

It ends with the tests, a visual review loop, the README and build-log updates, and a final verification.

The code-health spec split the controllers into pure navigators and thin connectors with shared helpers in `src/ui/shared`. Every new screen in this spec follows that shape, adds no per-screen copies of shared logic, and keeps knip clean.

### Facts this spec rests on

Checked against the working tree while writing this spec.

- `src/app/App.tsx` holds `screen` (`welcome`, `compose`, `learn`, `phrases`, `settings`, `about`) and a separate `choosing` flag. On Welcome, `useWelcomePress` subscribes to `alarm.screenHub`; the first down calls `sound.ensureRunning()`, and the matching up shows the Welcome choices when `welcomeChoice.get()` is null, or Compose when a choice is stored. The first press is never keyed.
- `src/ui/shared/WelcomeScreen.tsx` shows the wordmark "Sounder" in Fraunces, a brass rule, "SOUNDER" in Morse marks, the line "Press any key, tap or click to begin", a small knob picture, and the story lines "The key fell silent in 1999. / Press anything to wake it." Its header comment says nothing on it moves. It has no `BrassKey`. The whole viewport is one switch target.
- `src/ui/shared/WelcomeChoices.tsx` lists "Start talking" (highlighted first), "Learn Morse first" and "Back", uses `useScanScreen` over the shared scan-screen controller, and shows the eyebrow `Using: <source>`. Back or a long hold returns to Welcome.
- `src/state/welcome-choice-store.ts` stores `{ version: 1, chosen: "start" | "learn" }` under `sounder:v1:welcome` through `createValueStore`. `src/app/screen-deps.ts` clears it on Reset everything.
- The Compose empty-state teaching line "Tap the key for E" is drawn by `MessageLine.tsx` inside the message box, not by `StatusLine.tsx`. `StatusLine.tsx` is a polite live region that shows the latest announcement, a persistent notice, or "Ready", and the zone name while the switch is down.
- `src/ui/compose/menu-registry.ts`: the More item (order 850) has the submenu Settings, Learn, About, then Back. `NavigationTarget` is `"phrases" | "settings" | "learn" | "about"`.
- `src/ui/shared/SwitchScreenFrame.tsx` is the frame of Settings, About, Welcome choices and Learn: Header, optional eyebrow, title in Fraunces, content, status text, hold meter and brass key in one column. Eyebrows today: Settings uses `snapshot.subtitle ?? "Settings"` (so the top Settings screen shows "SETTINGS" above "Settings"), Learn shows "Learn" only while keying, Welcome choices show the active source, About and the lesson list show none.
- `src/ui/shared/scan-list.css` draws the highlight as a 4 px brass border plus `transform: scale(1.02)`, which makes the highlighted row wider than the others. `design-language.md` asks for "a 4 px `--brass` border, a slight scale-up and a pointer mark".
- `src/ui/compose/tree-layout.ts` is pure, with properties in `tree-layout.property.test.ts`: no overlap, inside bounds, deeper never larger, deterministic, and one height per width whatever the sequence. `MIN_FONT_SIZE` is 10. The deep level is drawn in two rows below the base, so its height is reserved for every sequence. The legend ("dot ← → dash", tested in `MorseTree.test.tsx`) sits just under the root.
- The screenshots in `docs/screenshots` show: at 1280 by 800, Learn sits in a phone-width column with a tree about 40 px wide and the status "Key E. E: dot"; Compose's message box fills its column and is mostly empty; at 390 by 844 the tree uses about 60 percent of the width and the tape's head marker splits the strip in two.
- `tests/e2e/helpers/switch.ts` `wake()` taps once and, when the Welcome choices are visible, holds to choose "Start talking". `tests/e2e/learn-guide.spec.ts` and `src/app/App.test.tsx` assert the current Welcome choices and their order.
- The axe helper in `compose-design.spec.ts` calls `page.clock.resume()` before `AxeBuilder.analyze()`, so the app's frames and timers run in real time during the scan.
- `playwright.config.ts`: `fullyParallel: true`, default workers locally, projects `chromium`, `mobile-chrome`, `offline` and `perf`; switch-flow specs run on the dev server by default.
- The last build-log checkpoint (code-health 8.3) records 147 unit test files with 1,173 tests, 1 perf test, and 217 passed, 24 skipped, 0 failed end-to-end tests. The build log does not record suite durations for code-health; the 5.7 and 8.7 minute figures come from the request.

### Conflicts with the steering files, and the compliant versions proposed

These need the user's confirmation before design.

1. **The demonstration and the tour illustrations move on their own.** `design-language.md` says motion only reports state, and `--signal` means "this is happening now". A self-playing demonstration lights the real components without a press. Proposed compliant version: the demonstration and each illustration carry a visible "Demonstration" caption so its lit signal is never mistaken for the operator's own press; they make no sound and no speech; nothing flashes more than three times a second; the completed frame (H, I and the spoken line) stays shown through each rest; the first press stops it; under reduced motion they are a still, complete frame. The information they carry is also in text (the screen-reader label and the card lines), so nothing important is lost on a timer (`one-switch.md` rule 4).
2. **The scan highlight scale-up.** Part B item 5 asks for a highlight that does not change the row's box. `design-language.md` asks for a slight scale-up and says the highlight is "also a border and a size change". Proposed compliant version: drop the scale-up; keep the 4 px brass border drawn inside the row's box, the pointer mark, and add a raised background, so the highlight still never relies on colour alone. This needs two lines of `design-language.md` changed (Layout, and the Colour rule about the scan highlight). The spec edits those lines only if the user confirms.
3. **Every list ends with Back** (`one-switch.md` rule 3). The request lists three Welcome choice cards. Proposed: keep a fourth item, "Back", which returns to the last tour card.
4. **The log scrolls inside itself on desktop.** `one-switch.md` forbids features that require scrolling, and `design-language.md` says Compose has no scrolling. Proposed: the page itself never scrolls, the newest log entry is always kept in view by the program, and scrolling the log is a pointer extra the operator never needs. Older entries may fade, but no log entry drops below 7:1 contrast against its background in any theme (`one-switch.md`: message and log text should reach AAA).
5. **"Hold for two seconds".** The long hold is the operator's own setting (default 7 units of 240 ms, 1,680 ms) and adaptive timing may lengthen it. A fixed "two seconds" is wrong for many operators. Proposed: card 4 and the menu hint state the duration from the operator's current effective long hold, rounded to the nearest half second, or name the hold meter's Menu zone instead of a number. The design chooses one and uses it in both places.
6. **"Press the space bar".** The switch key can be changed in Settings. Proposed: the prompt names the configured primary switch key ("the space bar" for the default Space).
7. **Where the hints appear.** The request says "the status line", but the line that teaches "Tap the key for E" is the empty message line. After the first letter the message is not empty, so the hints go in the Compose status line region. The status line is also the visible text equivalent of every sound cue (`one-switch.md` rule 7). Proposed: a hint never hides the text of the latest press or announcement; the design decides how the two share the status region without making Compose scroll at 360 by 640.
8. **A tour screen value.** `structure.md` lists the screen values. If the design adds a `tour` value (rather than a sub-state of Welcome, like `choosing` today), `structure.md`'s Screens and `ui/` folder list are updated to match, with the user's confirmation, since they are steering files.

### Decisions made in this spec (please confirm)

1. **The tour is reached two ways.** On a new device it runs after the first press on Welcome and ends on the Welcome choices. From "How it works" it runs the same four cards and then returns to Compose instead of showing the choices.
2. **Existing devices.** A device with a stored Welcome choice but no stored hint record is an operator from before this feature: the first press opens Compose as today, and the hints count as done. "How it works" makes the hints show again.
3. **How each hint ends.** The letter hint ends when a word ends (the first space). The word hint ends when a message is spoken. The suggestions hint ends when the operator opens the action menu. The Phrases hint ends when the operator opens Phrases or commits the first letter of the next message. Speaking the first message ends the letter, word and suggestions hints whether or not they were shown. At most one hint shows at a time; the design fixes the priority when two are due.
4. **Reset everything** in Settings also clears the hint record, as it clears the Welcome choice.
5. **Readable size on desktop.** "A readable size" for the Learn and Tour tree at the Desktop_Sizes is set at fourth-row letters of at least 14 px (Requirement 12.4); the phone minimum is the requested 11 px at 390 px wide.
6. **Existing tests.** An existing test whose Assertion describes the first-run path or a layout defect that this spec replaces is updated, through the shared wake helper where it only needs to reach Compose. Every such change is listed in the build log with its reason. Every other existing Assertion stays unchanged.

## Glossary

- **Sounder**: the web app as a whole.
- **Operator**, **Partner**, **Switch**, **Press**, **Tap**, **Hold**, **Long_Hold**, **Element**, **Unit**, **Letter_Pause**, **Word_Pause**, **Scan**: as defined in `structure.md`, `morse-engine.md` and `one-switch.md`.
- **Gesture**: one of Tap, Hold or Long_Hold, read by `scanGesture` outside Compose typing.
- **Visitor**: a person opening Sounder in a browser, for example a judge, before they key anything.
- **New_Device**: a browser profile with no stored Welcome choice under `sounder:v1:welcome`.
- **Returning_Device**: a browser profile with a stored Welcome choice.
- **App_Shell**: `src/app/App.tsx`, which holds the screen value and the services.
- **Welcome_Screen**: `src/ui/shared/WelcomeScreen.tsx`.
- **Wake_Press**: the first press on the Welcome_Screen. It lets audio start and is never keyed.
- **Demonstration**: the self-playing scene on the Welcome_Screen built from the app's real components at a small size.
- **Welcome_Prompt**: the line on the Welcome_Screen that says how to begin.
- **Lamp_Light**: the soft radial light behind the Welcome_Screen content.
- **Tour**: the four cards titled "How Sounder works".
- **Tour_Card**: one card of the Tour, with a headline, one or two short lines and an Illustration.
- **Illustration**: the small scene on a Tour_Card built from the app's real components.
- **Tour_Progress**: the four small marks showing which Tour_Card is shown.
- **Tour_Navigator**: the new pure navigator for the Tour, with the same view, gesture, context and effects shape as the other navigators.
- **Tour_Connector**: the new controller for the Tour, built on `createSwitchPresses`, `createEmitter` and `createAnnouncer`.
- **First_Run_Tour**: the Tour reached from the Wake_Press on a New_Device.
- **Replay_Tour**: the Tour reached from "How it works".
- **Welcome_Choices**: the scan list shown after the First_Run_Tour.
- **More_List**: the submenu of the More item in the Compose action menu.
- **Compose_Screen**: `src/ui/compose/ComposeScreen.tsx` and its controller.
- **Status_Line**: the Compose status line (`StatusLine.tsx`) and its live region.
- **Hint**: one of the four first-session teaching lines shown in Compose.
- **Hint_Sequence**: the pure module that decides which Hint, if any, is shown, from the hint record and Compose events.
- **Newer_Version_Data**: stored data whose version number is higher than the version this build writes.
- **Hint_Store**: the new persisted store holding which Hints are done, under the `sounder:v1:` namespace, built on `createValueStore`.
- **Switch_Screen_Frame**: `src/ui/shared/SwitchScreenFrame.tsx`, the shared frame of the scan-list screens.
- **Desktop_Layout**: the two-column layout used by Compose from its wide-screen breakpoint: content on the left, the brass key on the right.
- **Key_Box**: the bounding box of the brass key on screen.
- **Scan_List**: `src/ui/shared/ScanList.tsx` and its stylesheet `scan-list.css`.
- **Scan_Highlight**: the drawing that marks the highlighted item of a Scan_List.
- **Morse_Tree**: `MorseTree.tsx` and its pure layout `tree-layout.ts`.
- **Deep_Level**: the tree nodes past four Elements (digits and punctuation).
- **Tree_Legend**: the "dot ← → dash" caption of the Morse_Tree.
- **Tape**: `Tape.tsx`, the paper tape.
- **Head_Marker**: the mark on the Tape where new Elements are printed.
- **Screen_Label**: the small line above a screen title (the eyebrow).
- **Target_Code**: the code shapes under the target letter in Learn (`TargetCode.tsx`).
- **Number_Editor**: the Settings view for one number value (`NumberEditor.tsx`), with its value, ruler and zone preview.
- **Effective_Long_Hold**: the long hold threshold in force for the active switch source, from the engine's effective timing.
- **Wake_Helper**: `wake()` in `tests/e2e/helpers/switch.ts`.
- **Check_Command**: `npm run check` (typecheck, ESLint, Prettier check, unit tests and knip).
- **E2E_Command**: `npm run test:e2e`.
- **Build_Log**: `docs/build-log.md`.
- **Visual_Review**: one round of screenshots taken with the Playwright MCP server, critiqued against `design-language.md`, then fixed.
- **Review_Sizes**: 390 by 844 and 1280 by 800 in Telegraph, and 390 by 844 in High contrast and in Paper.
- **Desktop_Sizes**: 1280 by 800, 1440 by 900 and 1920 by 1080.
- **Closing_Summary**: the short report given when the work ends.

## Requirements

### Requirement 1: End-to-end slowdown, investigated first

**User Story:** As the person running the suite, I want to know why the end-to-end suite got slower after code-health and to have the slow axe tests pass reliably, so that a slow test tells me about a real problem.

#### Acceptance Criteria

1. WHEN the first task of this spec starts, THE implementer SHALL measure and record in the Build_Log the full E2E_Command duration and its passed, skipped and failed counts, before any source or test file is changed.
2. THE implementer SHALL record the duration of each Compose "message and log" axe test in `compose-design.spec.ts` both in a full parallel run and when run alone.
3. THE implementer SHALL compare per-test durations between the commit before the code-health spec and the current commit, on the same machine and settings, and record the tests whose duration grew the most.
4. THE implementer SHALL check the frame scheduling in `switch-presses.ts`, the announcer and live-region updates, the Wake_Helper and the axe helper for work that runs while the switch is up or while the clock runs in real time, and record what was found.
5. IF the investigation finds app code doing work while the switch is up and nothing is pending, THEN THE fix SHALL remove that work in the app, and a unit test SHALL pin the fix.
6. IF the investigation finds a cause in a shared test helper, THEN THE fix SHALL be made once in that helper, not in each test.
7. WHEN the Compose "message and log" axe tests run in a full parallel E2E_Command, THE tests SHALL pass within the default 30 s test timeout.
8. WHERE a test keeps a longer timeout or `test.slow()`, THE test SHALL carry a comment with the measured duration and the reason, and THE Build_Log SHALL record the measurement.
9. THE implementer SHALL record in the Build_Log the E2E_Command duration before the fix, after the fix, and the 5.7 minute reference from before code-health, with the machine load at each measurement.

### Requirement 2: Constraints that hold for all of this spec

**User Story:** As an operator, I want every new part of Sounder usable with my one switch and the rest of Sounder unchanged, so that a better first impression costs me nothing.

#### Acceptance Criteria

1. THE Tour, the Welcome_Choices, the Demonstration, the Hints and "How it works" SHALL each be usable with a single switch reporting only down and up, through the three Gestures of `one-switch.md`.
2. THE header comment of each new screen and component SHALL state its switch path (how the operator reaches it, moves through it and leaves it) and its place in the scan order.
3. THE Tour SHALL be built as a Tour_Navigator plus a Tour_Connector, using `createSwitchPresses`, `createEmitter`, `createAnnouncer` and `scanGesture` from `src/ui/shared` with no per-screen copy of press, frame, emitter or announcer handling.
4. THE Tour_Navigator and the Hint_Sequence SHALL be pure modules that import nothing from React, the DOM, `src/speech`, `src/state` or `src/app`.
5. THE new code SHALL keep every import direction allowed by the layering arrows of `structure.md` and SHALL pass the layering tests in `src/compose/layering.test.ts`, which SHALL also scan the Tour_Connector.
6. THE new code SHALL take all time from the injected clock and scheduler, with no direct call to `Date.now()`, `performance.now()`, `setTimeout` or `requestAnimationFrame` outside the existing injected services.
7. THE new code SHALL add no runtime dependency and make no network request at runtime.
8. THE initial JavaScript SHALL stay under 200 kB gzipped, as checked by `tools/check-bundle-budget.mjs`.
9. WHEN the Check_Command runs, THE knip step SHALL report no unused file, export, exported type, duplicate export or dependency, with no new ignore.
10. WHEN a press happens on any screen, THE screen SHALL show visual feedback within one animation frame, with no Demonstration, Illustration, Hint or layout work delaying that feedback.
11. THE new text SHALL use sentence case, plain verbs, no exclamation marks and no jargon, and SHALL use the domain words of `structure.md`.
12. WHEN the work is complete, THE existing tests SHALL pass, and THE Build_Log SHALL list every changed existing Assertion in the Build_Log with the reason under Decision 6.

### Requirement 3: The demonstration on Welcome

**User Story:** As a visitor, I want to see what Sounder does before I read anything, so that I understand the idea in a few seconds.

#### Acceptance Criteria

1. THE Welcome_Screen SHALL show the Demonstration under the wordmark and the story lines.
2. THE Demonstration SHALL be built from the app's real brass key, Tape and message line components at a small size.
3. WHILE the Demonstration plays, THE Demonstration SHALL show the key pressing four Taps, a pause and two Taps, the Tape printing each dot, the message line showing H and then I, and the line "Hi" shown as spoken.
4. WHEN one play of the Demonstration ends, THE Demonstration SHALL rest on its completed frame for a fixed time set in the design and then start again.
5. THE Demonstration SHALL carry a visible "Demonstration" caption.
6. THE Demonstration SHALL have the accessible name "Demonstration: four taps and two taps write HI, and Sounder says it".
7. THE Demonstration SHALL make no sound and no speech.
8. THE Demonstration SHALL change no element more than three times a second.
9. WHEN the Wake_Press goes down, THE Demonstration SHALL stop.
10. WHILE reduced motion is on, THE Demonstration SHALL show one still, complete frame with the four and two dots, the letters H and I, and the spoken line "Hi".
11. THE Demonstration SHALL take its time from the injected clock and scheduler, so that tests can drive it on virtual time.
12. THE Wake_Press SHALL only wake the app and SHALL never be keyed, as today.

### Requirement 4: The Welcome prompt

**User Story:** As a visitor on a laptop, I want to be told which key to press, so that I know how to begin.

#### Acceptance Criteria

1. WHERE the device has a physical keyboard, THE Welcome_Prompt SHALL read "Press the space bar, or press the brass key", naming the configured primary switch key in place of "the space bar" when the key is not Space.
2. WHERE the device has no physical keyboard, THE Welcome_Prompt SHALL read "Press the brass key".
3. THE design SHALL state how a physical keyboard is detected, and the detection SHALL make no network request and need no permission.
4. THE Welcome_Prompt SHALL be the only line on the Welcome_Screen that says how to begin, replacing "Press any key, tap or click to begin".

### Requirement 5: The first impression of Welcome

**User Story:** As a judge, I want the first screen to look like a cared-for instrument, so that I take the app seriously from the first second.

#### Acceptance Criteria

1. THE Welcome_Screen SHALL show, in this order from top to bottom on a phone, the wordmark in Fraunces, the story lines, the Demonstration and the Welcome_Prompt, and the real brass key in the same Key_Box as on the Compose_Screen.
2. WHILE the theme is Telegraph or Paper, THE Welcome_Screen SHALL show the Lamp_Light behind its content.
3. WHILE the theme is High contrast, THE Welcome_Screen SHALL show no Lamp_Light.
4. WHEN the Welcome_Screen first loads, THE Welcome_Screen SHALL play one reveal of its content lasting under one second.
5. WHILE the reveal plays, THE Welcome_Screen SHALL accept the Wake_Press.
6. WHILE reduced motion is on, THE Welcome_Screen SHALL show its content still and complete, with no reveal.
7. THE whole Welcome_Screen SHALL remain one switch target, so the operator does not need to aim.
8. THE Welcome_Screen text SHALL meet WCAG 2.2 AA contrast over the Lamp_Light in every theme.

### Requirement 6: Tour content

**User Story:** As a visitor who does not know Morse code, I want four short cards that explain Sounder, so that I understand who it is for and how a press becomes a voice.

#### Acceptance Criteria

1. THE Tour SHALL have the title "How Sounder works" and four Tour_Cards, shown one at a time.
2. THE first Tour_Card SHALL keep the meaning of the headline "One button. A whole voice." and say that Sounder is for people who cannot speak and can make only one reliable movement, and that one movement is enough to write anything and say it aloud.
3. THE first Tour_Card Illustration SHALL show the brass key with the switches it accepts named in text: the space bar, a touch on the screen, a game controller and an accessibility switch.
4. THE second Tour_Card SHALL keep the meaning of "Tap for a dot. Hold for a dash." and say that this is Morse code, that E is one Tap and T is one Hold, and that the tree shows where each press leads, dot to the left and dash to the right.
5. THE second Tour_Card Illustration SHALL show the hold meter filling past the dot zone into the dash zone, and the Morse_Tree with the paths to E and T lit.
6. THE third Tour_Card SHALL keep the meaning of "Pause, and the letter appears." and say that a short stop finishes a letter, a longer stop finishes a word, and that Sounder suggests the rest of the word.
7. THE third Tour_Card Illustration SHALL show the Tape printing four dots, H appearing in the message line, and one suggestion.
8. THE fourth Tour_Card SHALL keep the meaning of "Hold longer for the menu." and say that a longer hold opens the menu, that Speak says the message aloud, that Phrases has ready-made sentences, and that keying SOS raises the alarm.
9. THE fourth Tour_Card SHALL state the hold duration from the Effective_Long_Hold, or name the hold meter's Menu zone, as the design chooses under conflict 5.
10. THE fourth Tour_Card Illustration SHALL show the action menu with Speak highlighted and the spoken line.
11. THE Illustrations SHALL be built from the app's real components at a small size, with a visible "Demonstration" caption, no sound and no speech.
12. WHILE reduced motion is on, THE Illustrations SHALL each show one still, complete frame.
13. THE Tour_Progress SHALL show four small marks in the design language with the current one filled, and SHALL expose "N of 4" to screen readers.
14. WHEN a Tour_Card is shown, THE Tour_Connector SHALL announce its headline and lines once through a polite live region.
15. THE Tour copy SHALL follow the microcopy rules of Requirement 2.11 and the tone of `design-language.md`.

### Requirement 7: Tour switch path

**User Story:** As an operator, I want to move through the tour with my one switch at my own pace, so that I can read every card and always get out.

#### Acceptance Criteria

1. WHEN the operator taps on a Tour_Card other than the last, THE Tour SHALL show the next Tour_Card.
2. WHEN the operator taps on the last Tour_Card of the First_Run_Tour, THE Tour SHALL show the Welcome_Choices.
3. WHEN the operator holds on any Tour_Card of the First_Run_Tour, THE Tour SHALL show the Welcome_Choices.
4. WHEN the operator long holds on a Tour_Card other than the first, THE Tour SHALL show the previous Tour_Card.
5. WHEN the operator long holds on the first Tour_Card of the First_Run_Tour, THE App_Shell SHALL show the Welcome_Screen, and the Demonstration SHALL start again.
6. WHILE a Tour_Card is shown, THE hold meter SHALL label its zones for the Tour's Gestures (next, skip, back) like every other screen.
7. THE Tour SHALL change Tour_Card only in response to a Gesture, never on a timer.
8. WHERE two-switch mode is on, THE dot switch SHALL act as a Tap and THE dash switch SHALL act as a Hold on the Tour, and a long hold on either switch SHALL act as a Long_Hold.
9. THE Tour SHALL show one Tour_Card at a time, with no scan list, and the brass key SHALL have no scan position.

### Requirement 8: Welcome choices after the tour

**User Story:** As a newcomer, I want to be offered the quickest way to understand Sounder, which is to try it, so that I say something in my first minute.

#### Acceptance Criteria

1. WHEN the First_Run_Tour ends, THE Welcome_Choices SHALL list "Try it: a one-minute guide", "Start talking", "Show the tour again" and "Back", in that order, as cards with one short line each.
2. WHEN the Welcome_Choices are shown on a New_Device, THE Welcome_Choices SHALL highlight "Try it: a one-minute guide" first.
3. WHEN the operator chooses "Try it: a one-minute guide", THE App_Shell SHALL store the Welcome choice as "learn" and open the Learn guide at its first step, as "Learn Morse first" does today.
4. WHEN the operator chooses "Start talking", THE App_Shell SHALL store the Welcome choice as "start" and open the Compose_Screen.
5. WHEN the operator chooses "Show the tour again", THE Tour SHALL show the first Tour_Card, and no Welcome choice SHALL be stored.
6. WHEN the operator chooses "Back" or long holds on the Welcome_Choices, THE Tour SHALL show the last Tour_Card.
7. THE Welcome_Choices SHALL scan with Tap to the next item, wrapping, and Hold to choose.
8. WHEN the Wake_Press ends on a Returning_Device, THE App_Shell SHALL open the Compose_Screen with no Tour and no Welcome_Choices.
9. THE stored Welcome choice SHALL keep the key `sounder:v1:welcome` and the shape `{ version: 1, chosen }`, so that a choice stored before this spec still opens Compose.

### Requirement 9: How it works in More

**User Story:** As an operator or helper, I want to replay the tour at any time, so that I can show someone else how Sounder works.

#### Acceptance Criteria

1. THE More_List SHALL contain "How it works" before "Learn".
2. WHEN the operator chooses "How it works", THE App_Shell SHALL show the Replay_Tour at the first Tour_Card.
3. WHEN the operator taps on the last Tour_Card of the Replay_Tour, holds on any Tour_Card of the Replay_Tour, or long holds on the first Tour_Card of the Replay_Tour, THE App_Shell SHALL return to the Compose_Screen.
4. WHEN the Replay_Tour returns to the Compose_Screen, THE Compose_Screen SHALL show the same message and conversation log as when the operator left it.
5. WHEN the operator chooses "How it works", THE Hint_Store SHALL mark every Hint as not done.
6. THE Replay_Tour SHALL show no Welcome_Choices and SHALL leave the stored Welcome choice unchanged.

### Requirement 10: First-session hints in Compose

**User Story:** As a new operator, I want Compose to teach me each next step once, in place, so that I learn the app without a pop-up getting in my way.

#### Acceptance Criteria

1. THE Hints SHALL be: "Pause a little longer to end the word, or keep keying" (letter hint), "Hold for two seconds to open the menu, then choose Speak" with the duration stated as decided under conflict 5 (word hint), "Suggestions are first in the menu" (suggestions hint), and "Phrases in the menu has ready-made sentences" (Phrases hint).
2. WHEN the first letter of the session is committed and the letter hint is not done, THE Compose_Screen SHALL show the letter hint.
3. WHEN the first word of the session ends and the word hint is not done, THE Compose_Screen SHALL show the word hint.
4. WHEN suggestions first appear and the suggestions hint is not done, THE Compose_Screen SHALL show the suggestions hint.
5. WHEN the first message is spoken and the Phrases hint is not done, THE Compose_Screen SHALL show the Phrases hint.
6. WHEN the operator does what a shown Hint teaches, as listed in Decision 3, THE Compose_Screen SHALL hide that Hint and THE Hint_Store SHALL mark it done.
7. WHEN the first message is spoken, THE Hint_Store SHALL mark the letter, word and suggestions hints done.
8. THE Hint_Sequence SHALL show at most one Hint at a time and SHALL never show a Hint marked done.
9. THE Compose_Screen SHALL show a Hint in the Status_Line region, never in a pop-up, and never covering any other element.
10. WHILE a Hint is shown, THE Status_Line SHALL keep the text of the latest press or announcement visible.
11. WHEN a Hint is first shown, THE Status_Line SHALL announce the Hint text once through a polite live region.
12. THE Compose_Screen SHALL keep a Hint shown until the operator does what it teaches, with no timer hiding it.
13. THE Hint_Sequence SHALL do no work inside the switch down handler beyond what the Compose_Screen does today.
14. WHILE the Compose_Screen shows a Hint at 360 by 640, THE Compose_Screen SHALL not scroll.

### Requirement 11: Hint store

**User Story:** As a returning operator, I want hints I have already learned to stay gone, so that Compose does not keep teaching me.

#### Acceptance Criteria

1. THE Hint_Store SHALL persist which Hints are done under one key in the `sounder:v1:` namespace, with a version number, through `createValueStore`.
2. THE Hint_Store SHALL migrate any earlier stored value, including a damaged or unknown one, to a valid current value.
3. IF the stored hint record is Newer_Version_Data, THEN THE Hint_Store SHALL leave the stored text unchanged and run in memory, as the other stores do.
4. WHEN localStorage is blocked or a write fails, THE Hint_Store SHALL keep working in memory and report `"memory-only"` from `persistence()`.
5. WHEN a Returning_Device has no stored hint record, THE Hint_Store SHALL read every Hint as done.
6. WHEN the operator confirms Reset everything in Settings, THE Hint_Store SHALL be cleared.
7. THE README's privacy and storage section SHALL list the Hint_Store key.

### Requirement 12: Desktop layout on every screen

**User Story:** As a judge on a laptop, I want every screen to use the width of my screen with the key in one place, so that Sounder looks like one instrument and nothing is lost in empty space.

#### Acceptance Criteria

1. WHILE the viewport is at the Compose Desktop_Layout breakpoint or wider, THE Welcome_Screen, the Tour, the Welcome_Choices, Settings, Learn, About and Phrases SHALL use the Desktop_Layout: the screen's content in the left column and the brass key in the right column.
2. WHILE the viewport is one of the Desktop_Sizes, THE Key_Box on every screen SHALL equal the Key_Box on the Compose_Screen within 1 px in position and size.
3. WHILE the Desktop_Layout is used, THE hold meter and the screen status text SHALL keep the same place relative to the brass key as on the Compose_Screen.
4. WHILE the Desktop_Layout is used on Learn and on the Tour, THE target letter, the Target_Code, the Morse_Tree and the Illustrations SHALL fill the left column at a readable size, with the fourth-row tree letters at least 14 px.
5. WHILE the viewport is one of the Desktop_Sizes, THE content of every screen SHALL stay within a maximum line length and width set in the design, so that nothing is stretched.
6. WHILE the viewport is one of the Desktop_Sizes, THE page SHALL not scroll on the Compose_Screen, the Welcome_Screen or the Tour.
7. THE Desktop_Layout SHALL be declared once in shared styles or in the Switch_Screen_Frame, not copied per screen.
8. WHILE the viewport is 360 by 640 or 390 by 844, THE screens SHALL keep their phone layout, with the key at the bottom.

### Requirement 13: Compose desktop left column

**User Story:** As a partner reading from across the room, I want the Compose desktop view to read like a conversation, so that I follow what has been said and what is being written.

#### Acceptance Criteria

1. WHILE the Desktop_Layout is used, THE conversation log SHALL fill the space above the message, with the newest entry at the bottom.
2. WHEN a new entry is added to the log, THE Compose_Screen SHALL keep the newest entry in view without any operator action.
3. WHERE the log holds more entries than fit, THE log SHALL scroll inside its own box, and THE page SHALL not scroll.
4. WHILE the Desktop_Layout is used, THE older log entries SHALL step down in emphasis, and every log entry SHALL keep at least 7:1 contrast against its background in every theme.
5. WHILE the Desktop_Layout is used, THE message box SHALL sit at the bottom of the left column at a height set in the design, with the suggestion strip directly under it.
6. WHILE the Desktop_Layout is used, THE bottom edge of the suggestion strip SHALL align with the bottom edge of the Key_Box within 2 px.
7. THE message text SHALL stay at least 40 px at the Desktop_Sizes, as `design-language.md` requires.

### Requirement 14: The Morse tree on phones

**User Story:** As an operator on a phone, I want a tree I can read, so that I always see where my next press leads.

#### Acceptance Criteria

1. THE Morse_Tree SHALL span the full width of the content column.
2. WHILE the viewport is 390 px wide, THE fourth-row letters of the Morse_Tree SHALL be at least 11 px.
3. THE letters of the Morse_Tree SHALL each have at least 4.5:1 contrast against their node in every theme.
4. WHEN the sequence goes past four Elements, THE Morse_Tree SHALL draw the Deep_Level inside the tree's own area, with no height reserved for the Deep_Level when it is not in use.
5. THE Tree_Legend SHALL be placed so that no edge, node or letter of the Morse_Tree crosses it.
6. FOR ALL widths in the layout's range and all sequences, THE tree layout SHALL keep every letter at least the minimum letter size of the design (tree layout property, extended).
7. FOR ALL widths and sequences, THE existing tree layout properties (no overlap, inside bounds, deeper never larger, deterministic, one height per width) SHALL keep passing with the Deep_Level inside the tree's area.

### Requirement 15: The paper tape

**User Story:** As an operator, I want the tape to read as one strip of paper, so that the record of my presses is clear.

#### Acceptance Criteria

1. THE Tape SHALL be drawn as one continuous strip.
2. THE Head_Marker SHALL be slim: small notches at the top and bottom of the strip joined by a hairline.
3. WHILE the Tape is empty, THE Tape SHALL show its empty-state text to the left of the Head_Marker, with no line crossing the text.
4. THE Tape behaviour (inked Elements, letters printed beneath on commit, struck-through rejected sequences, stepping under reduced motion) SHALL stay as today.

### Requirement 16: Scan highlight geometry

**User Story:** As an operator scanning a list, I want the list to stay still while the highlight moves, so that I can follow the highlight from two metres.

#### Acceptance Criteria

1. THE Scan_Highlight SHALL be drawn without changing the highlighted item's box: the item SHALL have the same position, width and height whether highlighted or not.
2. THE items of one Scan_List of one kind SHALL each have the same height.
3. THE text of every Scan_List item SHALL be vertically centred in the item, highlighted or not.
4. THE Scan_Highlight SHALL keep a 4 px brass edge, a pointer mark and one further cue that is not colour, so that it never relies on colour alone.
5. THE Scan_Highlight SHALL be declared once in `scan-list.css` and used by the Welcome_Choices, Settings, Phrases, the lesson list, About and the guide end.
6. WHEN the highlight moves from one item to the next, THE edges of every other item SHALL stay within 0.5 px of where they were.
7. WHERE the user confirms conflict 2, THE `design-language.md` lines about the scan highlight scale-up SHALL be updated to the new highlight.

### Requirement 17: Screen labels

**User Story:** As a reader of any screen, I want headers built by one rule, so that I always know where I am.

#### Acceptance Criteria

1. THE design SHALL state one rule for when a Screen_Label is shown and what it says, applied to every screen that has a title, including the Tour and the Welcome_Choices.
2. THE Screen_Label SHALL never repeat the screen title, compared without regard to case.
3. THE rule SHALL be applied in the Switch_Screen_Frame or one shared helper, not per screen.
4. THE unit tests SHALL check, for every screen and Settings view, that the Screen_Label follows the rule and differs from the title.

### Requirement 18: Learn code shapes and status

**User Story:** As a learner, I want the code under the target letter to be clear and the status to read like a sentence, so that I know what to key.

#### Acceptance Criteria

1. THE Target_Code SHALL draw each dot with a diameter of about one third of the target letter's cap height, and each dash three dots long.
2. THE Target_Code SHALL space its Elements in the same proportion as the Tape.
3. THE Learn status line SHALL read as one natural sentence naming the letter, its Elements and the presses, for example "E is one dot. Tap once.", with no repeated words.
4. THE Learn spoken and live-region text SHALL match the new status sentence.
5. THE guided first minute SHALL otherwise keep its steps, texts and switch path as today.

### Requirement 19: The number editor

**User Story:** As a helper adjusting a timing, I want the value, ruler and preview grouped together, so that the editor does not look half empty.

#### Acceptance Criteria

1. THE Number_Editor SHALL size its area to its content, or balance the free space, so that the value, the ruler and the zone preview sit as one group.
2. WHILE the Number_Editor is shown at 390 by 844 and at 1280 by 800, THE empty space below the zone preview SHALL be no larger than the space between the value and the ruler.
3. THE Number_Editor switch path and scan order SHALL stay as today.

### Requirement 20: Property tests

**User Story:** As a reader of the tests, I want the new rules proved over arbitrary inputs, so that the tour and hints cannot trap or nag an operator.

#### Acceptance Criteria

1. FOR ALL Tour_Navigator states and Gesture sequences, THE Tour_Navigator SHALL always offer a way back (Long_Hold reaches the previous card, the Welcome_Screen or the Compose_Screen) and a way out (Hold reaches the Welcome_Choices in the First_Run_Tour or the Compose_Screen in the Replay_Tour).
2. FOR ALL Tour_Navigator states, a Tap SHALL move forward by exactly one Tour_Card or, on the last Tour_Card, leave the Tour, and SHALL never skip a Tour_Card.
3. FOR ALL Tour_Navigator states in the First_Run_Tour, a Hold SHALL reach the Welcome_Choices.
4. FOR ALL Gesture sequences, THE Tour_Navigator's card index SHALL stay within the four Tour_Cards.
5. FOR ALL sequences of Compose events, THE Hint_Sequence SHALL never show a Hint twice and SHALL show no Hint other than the Phrases hint after the first spoken message.
6. FOR ALL sequences of Compose events, THE Hint_Sequence SHALL show at most one Hint at a time.
7. FOR ALL earlier stored values, including arbitrary JSON and damaged text, THE Hint_Store migration SHALL give a valid current value.
8. FOR ALL valid hint records, writing then reading through the Hint_Store SHALL give an equal value (round trip).
9. THE property tests SHALL use fast-check with at least 100 runs each and sit next to their modules as `*.property.test.ts`.

### Requirement 21: End-to-end tests

**User Story:** As the person judging whether this is done, I want the new flows driven by the switch key alone, so that I know a one-switch operator can complete them.

#### Acceptance Criteria

1. THE new end-to-end tests SHALL use only Space keydown and keyup on Playwright's fake clock.
2. THE end-to-end tests SHALL show that a new visitor sees the Demonstration, goes through all four Tour_Cards, chooses "Try it: a one-minute guide" and reaches the first step of the Learn guide.
3. THE end-to-end tests SHALL show that a Hold on the first Tour_Card reaches the Welcome_Choices.
4. THE end-to-end tests SHALL show that a Returning_Device goes from the Wake_Press straight to the Compose_Screen.
5. THE end-to-end tests SHALL show that "How it works" from the More_List replays the Tour and returns to the Compose_Screen with the message unchanged.
6. THE end-to-end tests SHALL show that the Hints appear in order and that no Hint other than the Phrases hint appears after the first spoken message.
7. THE end-to-end tests SHALL run axe with colour contrast on the Welcome_Screen, each Tour_Card and the Welcome_Choices, in Telegraph, High contrast and Paper, with no violations.
8. THE end-to-end tests SHALL show that at 1280 by 800 the Key_Box on every screen equals the Key_Box on the Compose_Screen within 1 px.
9. THE Wake_Helper SHALL take a new device through the new first-run path to the Compose_Screen, so that existing tests that only need Compose are updated in that one helper.

### Requirement 22: Visual review loop

**User Story:** As the person preparing the submission, I want each screen checked by eye against the design language, so that the first impression holds up in screenshots and in the video.

#### Acceptance Criteria

1. WHEN a Visual_Review runs, THE implementer SHALL capture, with the Playwright MCP server, the Welcome_Screen, each Tour_Card, the Welcome_Choices, the Compose_Screen with a Hint, Settings, a lesson and About, at the Review_Sizes, inspecting fewer images closely rather than many quickly.
2. WHEN a Visual_Review runs, THE implementer SHALL check every captured screen at 360 by 640 for overflow only.
3. WHEN a Visual_Review runs, THE implementer SHALL critique each screenshot against `design-language.md`: one focal point, one spacing rhythm, aligned edges and baselines, nothing cramped or empty, and the same instrument as the Compose_Screen.
4. WHEN a Visual_Review finds a problem, THE implementer SHALL fix it and run another Visual_Review, until a round finds no problem.
5. THE Build_Log SHALL record each Visual_Review round's findings and changes.
6. WHEN the Visual_Reviews are done, THE matching files in `docs/screenshots` SHALL be replaced through `npm run screenshots`, with new files added for the Tour and the Hint.
7. THE README screenshot tables SHALL list exactly the files in `docs/screenshots` that they show.

### Requirement 23: README, build log and steering

**User Story:** As a judge, I want the documents to describe the app as it is, so that what I read matches what I open.

#### Acceptance Criteria

1. THE README's "The first minute" section SHALL describe the Demonstration, the Tour, the Welcome_Choices and the Hints as built.
2. THE README's feature list SHALL list the Demonstration, the Tour, "How it works" and the Hints with their modules.
3. THE README SHALL describe only files and features that exist, and `tools/repository-docs.test.ts` SHALL pass.
4. THE Build_Log SHALL have one row per task of this spec, including the slowdown measurements of Requirement 1 and every changed existing Assertion.
5. WHERE the design adds a screen value or a `src/ui` folder, THE `structure.md` Screens list and folder list SHALL be updated to match, after the user confirms.

### Requirement 24: Final verification and closing summary

**User Story:** As the person who asked for this work, I want proof that it is done and nothing broke, so that I can submit with confidence.

#### Acceptance Criteria

1. WHEN each numbered task group ends, THE Check_Command SHALL pass.
2. WHEN the work is complete, THE Check_Command, including knip, SHALL pass.
3. WHEN the work is complete, THE E2E_Command SHALL pass with no failed tests and no more skipped tests than at the start of this spec.
4. THE Closing_Summary SHALL state the unit, property, perf and end-to-end test counts before and after, and the E2E_Command duration before and after.
5. THE Closing_Summary SHALL state what changed on each screen: Welcome, the Tour, the Welcome_Choices, Compose, Learn, Settings, Phrases and About.
6. THE Closing_Summary SHALL list every point the implementer is unsure about.
