# Requirements Document

## Introduction

This spec has two parts.

**Part A, code style.** Prettier is configured at 80 columns while the code is written at about 100, so 161 files fail `prettier --check` and nothing enforces formatting. Part A sets the width to 100, adds format scripts and a format-on-save hook, adds a Code style section to `tech.md`, adds a read-only `code-reviewer` agent, fixes the Node engine range, and removes the ghost operator, which was never built. Part A is done before any Part B work and is recorded in `docs/build-log.md`.

**Part B, settings and learn.** It adds the screens that are still placeholders today:

- **Settings**: grouped scan lists (Input, Timing, Voice, Sound, Display, Data) for every setting, usable with one switch, with a number editor that steps a value on a ruler, live theme swatches, a text size sample, a timing preview and a vibration setting.
- **About**: a typographic page with the story, a three-mark timeline, the medical disclaimer, the privacy promise, the licence, the credits and the version.
- **Welcome choices**: after the first press on the existing Welcome screen, two cards, Start talking and Learn Morse first. The choice is remembered.
- **Guided first minute**: six short steps from a first dot to hearing "Hi" spoken.
- **Lessons**: six lessons that introduce letters by frequency, with saved progress and a quiet stamp on each finished lesson.

The spec builds on what exists: the Compose settings store (`sounder:v1:compose-settings`, version 1, with `sanitiseSettings`), `clampTimingConfig` and `defaultTimingConfig` in `src/engine/config.ts`, `effectiveTiming`, `resetAdaptive`, the Session that holds per-source timing and adaptive state in memory, `SwitchHub.setEnabledSources`, `setKeyboardConfig` and `setSwitchingMode`, the Menu_Item_Registry, the shared Header, ScanList, scan gesture, Brass_Key, Hold_Meter, MorseMarks and LiveRegion in `src/ui/shared`, the Morse_Tree in `src/ui/compose`, the Phrases_Screen as the pattern for a scan-list screen, the Speaker and Sound_Service in `src/speech`, the three theme classes in `src/ui/theme.css`, and the Space-only e2e helpers with the fake clock and fake `speechSynthesis`.

Every Part B requirement follows `one-switch.md`. Tap, hold and long hold are the only gestures.

### Switch path summary

- **Action_Menu, More**. Reach: long hold in Compose opens the Action_Menu; taps reach More; a hold opens the More_List. Items: Settings, Learn, About, Back. Leave: long hold or Back returns to the Action_Menu.
- **Settings_Screen**. Reach: More, then Settings. Items: Input, Timing, Voice, Sound, Display, Data, Back. Leave: long hold or Back returns to Compose.
- **Setting_Group** (one per group). Reach: choose the group. Items: the group's rows, then Back. Leave: long hold or Back returns to the Settings_Screen with that group highlighted.
- **Option_List** (choice settings). Reach: choose a choice row. Items: each option, then Back. Leave: choosing an option applies it and returns; long hold or Back returns without a change.
- **Number_Editor**. Reach: choose a number row. Tap steps the value up and wraps; hold confirms; long hold cancels. Leave: confirm or cancel returns to the group with the row highlighted.
- **Switch_Check** and **Timing_Check**. Reach: confirming a change that could leave the operator without a working switch. Leave: confirming keeps the change; a long hold undoes it.
- **Confirmation_Step** (Data group). Items: Cancel (highlighted first), then the confirm item. Leave: long hold or Cancel returns to the Data group.
- **About_Screen**. Reach: More, then About. Items: each section, then Back. Tap moves through the sections; hold or long hold on any item returns to Compose; hold on Back returns to Compose.
- **Welcome_Choices**. Reach: the first press on the Welcome screen, while no Welcome_Choice is stored. Items: Start talking, Learn Morse first, Back. Leave: Start talking opens Compose; Learn Morse first opens the Guide; long hold or Back returns to the Welcome screen.
- **Guide**. Reach: Learn Morse first on Welcome_Choices, or the First minute card in the Lesson_List. In keying steps: tap is a dot, hold is a dash, long hold leaves. At the end: Start talking, Lessons, Close. Leave: long hold or Close returns to where the Guide was opened from (Compose when opened from Welcome_Choices).
- **Lesson_List**. Reach: More, then Learn. Items: First minute, Lessons 1 to 6, Back. Leave: long hold or Back returns to Compose.
- **Lesson**. Reach: choose a lesson card. Tap is a dot, hold is a dash, long hold saves progress and returns to the Lesson_List.

### Decisions made in this spec (please confirm)

1. **Where Settings, Learn and About live.** The Action_Menu gets one new item, More (order 850, after Clear learned words and before Alarm), which opens the More_List. Back from Settings, Learn and About returns to Compose with the menu closed, as Phrases does.
2. **Which key is the switch.** Typing a key name breaks the one-switch rule. Instead, choosing the switch key row starts a Key_Capture: the next key the operator presses becomes the candidate, and a Switch_Check then asks for a hold on that new key. The current switch keeps working throughout, so a long hold on it cancels. Tab, Escape and Enter are refused (Enter is the carer's key for Stop alarm). In two-switch mode the rows are Dot key and Dash key.
3. **Changes that could lose the switch.** Turning a switch source off, changing the keying mode and changing the switch key take effect only after a Switch_Check proves the new configuration works. The source that delivered the choosing press cannot be turned off from that press. Changing unit, long hold or minimum press, and resetting learned timing, are followed by a Timing_Check: "Keep new timing" is highlighted first and is kept by a hold under the new timing; a long hold under the new timing undoes the change. These checks have no timer.
4. **Values that leave no tap.** A minimum press at or above the dot/dash threshold (configured dot/dash units × unit) would make every press a hold or longer. The Number_Editor skips such values.
5. **Classification while editing.** While the Number_Editor is open, presses are classified with the timing in effect when the editor opened. The pending value is shown in the Timing_Preview, not applied to the switch.
6. **One timing profile.** The configured timing values apply to the keyboard, screen key and game controller alike. Adaptive state stays per source in the Session. Changing the unit resets the adaptive state of every source from the new configuration, so the change has a visible effect.
7. **Step sizes.** Unit steps by whole words per minute from 1 to 20 (1200 ms to 60 ms; tap goes one word per minute faster). Long hold, letter pause and word pause step by 1 unit; word pause goes 6 to 30 and then Off. Minimum press steps by 10 ms. Text size steps by 10 percent from 100 to 200. Voice rate and pitch step by 0.1 from 0.5 to 2.0. Volume steps by 10 percent from 0 to 100. A stored value between steps moves to the next step above on the first tap.
8. **Text size range.** The stored range today is 50 to 200 percent. This spec narrows it to 100 to 200 percent, because 100 percent is the 28 px minimum for the message. Migration raises smaller values to 100 percent.
9. **Volume** sets the gain of the sidetone, the sounder clicks and the cues. The alarm stays at full gain. The default is 100 percent, today's level.
10. **Theme on first run.** The stored theme is empty until the operator chooses one. While empty, `prefers-contrast: more` gives High contrast, otherwise `prefers-color-scheme: light` gives Paper, otherwise Telegraph. Reduced motion has an explicit Follow system option, which is the default.
11. **Storage.** Settings stay under `sounder:v1:compose-settings` with the version raised to 2. Lesson progress goes under `sounder:v1:learn` and the Welcome_Choice under `sounder:v1:welcome`, each with a version and a migration function. Adaptive state stays in memory, as today.
12. **Reset everything** resets Voice, Sound and Display settings, learned words, phrases, lesson progress, the Welcome_Choice and the conversation log. It keeps the Input and Timing settings and the learned timing, so the operator still has a working switch; the confirmation says so.
13. **Remembered welcome choice.** Returning operators still see the Welcome screen, because its first press is the gesture that lets audio start. With a Welcome_Choice stored, that press opens Compose directly.
14. **Welcome_Choices has a Back item**, as every list must. It returns to the Welcome screen.
15. **The Guide ends with a list**: Start talking, Lessons, Close. Close returns to where the Guide was opened from.
16. **About is a scan list of sections**, so a long page can be read at 360 by 640 with no scrolling input: each tap brings the next section into view.
17. **Lesson content.** Each lesson asks for each of its letters once in the listed order, then two practice words. Each practice word uses only letters from that lesson and earlier lessons and is in the bundled word list. A lesson in progress resumes where the operator left it. Choosing a finished lesson starts it again and keeps its stamp.
18. **SOS while learning.** Keying SOS as one unbroken sequence in the Guide or a Lesson raises the alarm, as in Compose.
19. **Haptics.** A press gives a 10 ms pulse on down and a committed letter gives a 30 ms pulse. Pulses beyond three in any one second are dropped. While the alarm shows, Haptics sends no pulses; the alarm itself does not vibrate in this spec.
20. **Swatches use the signal colour.** The theme swatch shows each theme's signal colour as a small chip. This is the only static use of `--signal`, because the swatch documents the palette.
21. **Brass_Key on the new screens.** Settings, About, Welcome_Choices, the Guide and Lessons keep the Brass_Key and Hold_Meter at the bottom, as Phrases does, so a touch operator has a target and every press has visible feedback.
22. **Generated data files.** `src/data/word-list.ts` is a template literal that Prettier leaves alone. `src/data/blocklist.ts` prints eight words per line, which Prettier would reflow. The generator will print one word per line, so both files pass `prettier --check` without being ignored.

## Glossary

- **Operator**, **Partner**, **Helper**: as in `product.md`.
- **Switch**: any switch source reporting down and up through the Switch_Hub.
- **Switch_Hub**: the object created by `createSwitchHub` in `src/input`.
- **Switch_Source**: one of keyboard, pointer (shown as "Screen key") and gamepad (shown as "Game controller").
- **Active_Source**: the Switch_Source that delivered the most recent press.
- **Press**: one switch down followed by its matching up.
- **Tap**, **Hold**, **Long_Hold**: a Press classified by the engine classifier as dot, dash or long hold with the Effective_Timing of its source. In two-switch mode the dot switch gives Tap, the dash switch gives Hold, and a long hold on either switch is a Long_Hold.
- **Effective_Timing**: the result of `effectiveTiming(config, adaptive)` for one source, from the Session.
- **Session**: the in-memory state for the page's lifetime: Message, Conversation_Log, tape and per-source TimingConfig and adaptive state.
- **Keyer**: the engine reducer `keyerReduce`.
- **Committed_Letter**: a character output of the Keyer.
- **App**: the app shell in `src/app` that holds the single `screen` value.
- **Compose_Screen**, **Phrases_Screen**, **Action_Menu**, **Menu_Item_Registry**, **Header**, **Content_Column**, **Morse_Tree**, **Tape**, **Brass_Key**, **Hold_Meter**, **Live_Region**: the existing elements of those names.
- **Scan_Highlight**: the shared highlight: a 4 px `--brass` border, a slight scale-up and a pointer mark.
- **Scan_List**: a list with one highlighted item, where Tap moves to the next item and wraps, Hold chooses the item and Long_Hold goes back one level.
- **Unavailable_Item**: a scan item that stays in the scan order, is marked "Unavailable" in text with its reason shown, and on choose only announces the reason and plays the "rejected" Cue.
- **Cue**: one of the sounds letter committed, rejected, menu opened and item chosen.
- **Speaker**: the interface in `src/speech` with `speak(text)`, `cancel()`, `isAvailable()` and the voice list.
- **Sound_Service**: the interface in `src/speech` that plays the sidetone, sounder clicks, Cues and the alarm.
- **Sound_Mode**: Tone, Sounder or Off.
- **Alarm**: the state in which the Alarm_Overlay shows and the alarm sound plays, from the phrases-and-alarm spec.
- **Clock**, **Scheduler**: the injected monotonic clock and frame scheduler.
- **Swatch**: four small chips showing one Theme's background, text, brass and signal colours.
- **Theme**: Telegraph (default), High contrast or Paper.
- **Reduced_Motion**: the state in which the reduced motion setting is On, or is Follow system while `prefers-reduced-motion: reduce` matches.
- **More_Item**: the new Action_Menu item labelled "More".
- **More_List**: the Scan_List opened by the More_Item: Settings, Learn, About, Back.
- **Settings_Store**: the persisted settings store in `src/state`, today `createComposeSettingsStore`.
- **Settings**: the persisted settings object, version 2, defined in Requirement 9.
- **Settings_Migration**: the function that turns any stored settings value of an earlier version into valid Settings.
- **Settings_Screen**: the new screen in `src/ui/settings`.
- **Setting_Group**: one of Input, Timing, Voice, Sound, Display and Data, shown as a Scan_List of Setting_Rows.
- **Setting_Row**: one row of a Setting_Group, showing its label and its current value.
- **Choice_Row**, **Toggle_Row**, **Number_Row**, **Action_Row**: a Setting_Row that opens an Option_List, flips between two values, opens the Number_Editor, or runs an action.
- **Option_List**: the Scan_List of a Choice_Row's options, then Back.
- **Number_Editor**: the state in which a Number_Row's value is stepped.
- **Step_Set**: the ordered, finite list of values a Number_Row can take, given in Requirement 13.
- **Value_Stepper**: the pure function that returns the next value in a Step_Set after a Tap.
- **Value_Ruler**: the horizontal ruler in the Number_Editor with one tick per step and a brass marker at the pending value.
- **Timing_Preview**: a copy of the Hold_Meter's zone bar drawn with the pending timing value, shown in the Number_Editor for timing rows.
- **Safe_Timing**: a timing configuration in which the minimum press is shorter than the configured dot/dash threshold in milliseconds.
- **Key_Capture**: the state in which the next key pressed becomes the candidate switch key.
- **Switch_Check**: a step that applies a proposed input configuration only after the operator makes the requested presses with it, while the current configuration still works for cancelling.
- **Timing_Check**: a two-item Scan_List, "Keep new timing" then "Undo", classified with the new timing, shown after a timing change.
- **Confirmation_Step**: a two-item Scan_List, Cancel then a confirm item, that guards a destructive action.
- **Haptics**: the module that sends vibration pulses through the Vibration API behind an interface.
- **Pulse_Limiter**: the pure rule that drops a pulse when three pulses have already started in the previous 1000 ms.
- **About_Screen**: the new screen in `src/ui/about` or `src/ui/shared` that shows the About sections.
- **Timeline**: the thin rule on the About_Screen with three marks: 1844, 1999 and Today.
- **Welcome_Screen**: the existing first screen.
- **Welcome_Choices**: the Scan_List of two choice cards and Back shown after the first press on the Welcome_Screen.
- **Welcome_Choice**: the stored fact that the operator has chosen Start talking or Learn Morse first.
- **Guide**: the guided first minute, six steps in `src/ui/learn`.
- **Guide_Step**: one step of the Guide.
- **Lesson**: one of the six lessons in Requirement 26.
- **Lesson_List**: the Scan_List of the First minute card, the six lesson cards and Back.
- **Lesson_Card**: one card in the Lesson_List.
- **Stamp**: the small inked mark on a finished Lesson's card, with the text "Done".
- **Lesson_Engine**: the pure reducer that runs the Guide and Lessons: target letters, progress and the way back.
- **Learn_Progress**: the persisted record of finished Lessons and the position in an unfinished Lesson.
- **Target_Letter**: the letter the Guide_Step or Lesson asks for next.
- **Target_Path**: the path from the root of the Morse_Tree to the Target_Letter.
- **Fake_Clock**: Playwright's installed clock in the e2e tests.
- **Screenshot_Set**: the PNG files saved to `docs/screenshots/`.
- **Format_Check**: the `npm run format:check` script.
- **Code_Style_Section**: the "Code style" section of `.kiro/steering/tech.md`.
- **Code_Reviewer**: the custom agent defined in `.kiro/agents/code-reviewer.json`.
- **Build_Log**: `docs/build-log.md`.

## Requirements

## Part A: Code style

### Requirement 1: Prettier at the width the code uses

**User Story:** As a maintainer, I want formatting enforced at the width the code is written at, so that the repository stays consistent without hand fixes.

#### Acceptance Criteria

1. THE `.prettierrc` file SHALL set `printWidth` to 100 and SHALL keep `semi`, `singleQuote`, `trailingComma`, `tabWidth` and `useTabs` at their current values.
2. THE `package.json` file SHALL define a `format` script that runs `prettier --write .` and a `format:check` script that runs `prettier --check .`.
3. THE `check` script SHALL run the typecheck, ESLint, the Format_Check and the unit tests, and SHALL fail when any of them fails.
4. THE `.prettierignore` file SHALL list `dist`, `node_modules`, `sounder-kickoff`, `test-results`, `playwright-report` and `.kiro`.
5. THE word-list generator in `tools/word-list/build-word-list.mjs` SHALL emit `src/data/word-list.ts` and `src/data/blocklist.ts` in a form that `prettier --check` accepts unchanged.
6. WHEN `npm run format` has been run once over the repository, THE repository SHALL pass the Format_Check and `npm run check`.

### Requirement 2: Format on save

**User Story:** As a maintainer, I want every saved source file formatted, so that no change reintroduces unformatted code.

#### Acceptance Criteria

1. THE file `.kiro/hooks/format-on-save.json` SHALL define a PostFileSave hook whose matcher accepts `.ts`, `.tsx`, `.css` and `.mjs` files under `src/`, `tests/` and `tools/` and no other files.
2. WHEN a matching file is saved, THE format-on-save hook SHALL run `prettier --write` on that one file only.
3. THE format-on-save hook SHALL have a timeout of no more than 15 seconds.

### Requirement 3: Code style section in tech.md

**User Story:** As a maintainer, I want the code style written down, so that people and agents follow the same rules.

#### Acceptance Criteria

1. THE Code_Style_Section SHALL state that names come from the domain vocabulary in `structure.md` and `morse-engine.md`, with no abbreviations except well-known ones.
2. THE Code_Style_Section SHALL state one responsibility per module, one task per function, a split when a function or closure grows past about 60 lines or holds many unrelated pieces of state, and that files over about 300 lines, excluding tests and generated data, need a stated reason.
3. THE Code_Style_Section SHALL state that pure logic lives in plain TypeScript modules with tests and that React components render and forward events only.
4. THE Code_Style_Section SHALL state that comments explain why, and that commented-out code, dead code, unused exports and stray debug logging are not allowed.
5. THE Code_Style_Section SHALL state that errors are handled where they can be acted on, with a message saying what happened and what to do, and that empty catch blocks are not allowed.
6. THE Code_Style_Section SHALL state that tests read as specifications: they describe what the operator experiences, test one behaviour each and duplicate no logic from the code under test.
7. THE Code_Style_Section SHALL fit in no more than 25 lines.
8. THE code written for this spec SHALL follow the Code_Style_Section.

### Requirement 4: Code reviewer agent

**User Story:** As a maintainer, I want a read-only reviewer agent, so that the code can be judged the way a senior engineer would read it.

#### Acceptance Criteria

1. THE Code_Reviewer SHALL use the same configuration format as `.kiro/agents/switch-auditor.json`, with field names checked against the current Kiro agent configuration reference.
2. THE Code_Reviewer SHALL list as resources every steering file, `README.md` and the Build_Log.
3. THE Code_Reviewer SHALL be allowed to read files and to run `npm run check`, `tsc`, `eslint`, `prettier --check` and `npx knip`, and other read-only shell commands.
4. THE Code_Reviewer SHALL be denied the write tool in its `tools` list and in its `permissions` rules, and SHALL be denied shell commands that write, move or delete files or change git state.
5. THE Code_Reviewer prompt SHALL ask for a review of `src`, `tests`, `tools` and configuration against the Code_Style_Section, the layering in `structure.md` and `one-switch.md`.
6. THE Code_Reviewer prompt SHALL name the issues to look for: modules or closures with too many responsibilities or too much mutable state (for example `src/ui/compose/compose-controller.ts`), long or deeply nested functions, duplicated logic, names outside the domain vocabulary, dead code, unused exports or dependencies, comments that restate the code or are out of date, inconsistent patterns between features, swallowed errors and hard-to-read tests.
7. THE Code_Reviewer prompt SHALL exclude formatting and taste without a concrete cost.
8. THE Code_Reviewer prompt SHALL ask for a numbered list ordered by impact, each with file and line range, what is wrong, why it matters to a reader and a concrete change, ending with the five changes that would most improve how the code reads.

### Requirement 5: Node version

**User Story:** As a maintainer, I want local installs on Node 24 to work without warnings, so that CI and local runs agree.

#### Acceptance Criteria

1. THE `package.json` file SHALL set `engines.node` to `^24 || ^26`.
2. THE files under `.github/workflows` SHALL stay unchanged (the push token cannot change them); their `node-version-file` setting SHALL resolve the engines range to the newest 26.x release.

### Requirement 6: Remove the ghost operator

**User Story:** As a reader of the repository, I want the docs to describe only what exists, so that I am not sent looking for a tool that was never built.

#### Acceptance Criteria

1. THE `README.md` file and every file in `.kiro/steering` SHALL contain no mention of the ghost operator or of `tools/ghost-operator`.
2. THE repository SHALL contain no `tools/ghost-operator` folder.
3. THE `morse-engine.md` steering file SHALL keep a `fileMatchPattern` that covers `src/engine/**`, `src/input/**` and `src/compose/**`.

### Requirement 7: Record Part A

**User Story:** As a maintainer, I want the code style work recorded, so that the history explains the large formatting change.

#### Acceptance Criteria

1. WHEN a Part A task is finished, THE Build_Log SHALL gain one row for that task.
2. THE Part A tasks SHALL be finished before any Part B task starts.

## Part B: Settings and learn

### Requirement 8: More in the Action_Menu

**User Story:** As an operator, I want Settings, Learn and About in one place in the menu, so that the menu stays short.

#### Acceptance Criteria

1. THE Menu_Item_Registry SHALL provide the More_Item labelled "More" with order 850, after Clear learned words and before Alarm.
2. WHEN the More_Item is chosen, THE Action_Menu SHALL show the More_List with the items Settings, Learn, About and Back, with Settings highlighted.
3. WHEN Settings, Learn or About is chosen in the More_List, THE Action_Menu SHALL close, THE Sound_Service SHALL play the "item chosen" Cue, and THE App SHALL show the Settings_Screen, the Lesson_List or the About_Screen.
4. WHEN Back is chosen or a Long_Hold occurs in the More_List, THE Action_Menu SHALL show its top list with the More_Item highlighted.
5. WHEN the App leaves the Settings_Screen, the Lesson_List or the About_Screen to the Compose_Screen, THE App SHALL keep the Message, the Conversation_Log and the Session timing unchanged.
6. WHEN the App changes screen while a Press is in progress, THE screen being shown SHALL ignore the "up" event that ends that Press.

### Requirement 9: Settings shape and persistence

**User Story:** As a helper, I want every setting kept on the device and carried across versions, so that the operator's setup survives reloads and updates.

#### Acceptance Criteria

1. THE Settings SHALL hold: enabled Switch_Sources, keying mode, the keyboard switch keys (primary, dot, dash), unit, long hold, letter pause, word pause or Off, minimum press, adaptive timing on or off, voice, voice rate, voice pitch, Sound_Mode, volume, vibration on or off, Theme or empty, text size and reduced motion (Follow system, On or Off).
2. THE Settings_Store SHALL persist the Settings to localStorage under `sounder:v1:compose-settings` with version 2 and a Settings_Migration.
3. THE Settings_Store SHALL pass every timing value through `clampTimingConfig` before storing or using it.
4. WHEN no stored Settings exist, THE Settings_Store SHALL start with the defaults: keyboard, pointer and gamepad enabled; one-switch; Space, KeyF and KeyJ; the timing defaults of `defaultTimingConfig("keyboard")`; adaptive on; browser default voice; rate 1.0; pitch 1.0; Tone; volume 100 percent; vibration on; Theme empty; text size 100 percent; reduced motion Follow system.
5. WHEN a stored version 1 value is read, THE Settings_Migration SHALL keep its Sound_Mode, voice and keying mode, SHALL raise a text size below 100 percent to 100 percent, and SHALL give every new field its default.
6. IF a stored field is missing, malformed or out of range, THEN THE Settings_Store SHALL replace that field with its default or its clamped value and keep the other fields.
7. IF the stored version is newer than version 2, THEN THE Settings_Store SHALL use the defaults in memory and SHALL leave the stored value unchanged.
8. IF writing to localStorage fails, THEN THE Settings_Store SHALL keep the Settings in memory, and THE Settings_Screen SHALL show a persistent line saying that settings cannot be saved on this device and will be lost when the page closes.
9. FOR ALL stored values with a version from 0 to 2, THE Settings_Migration SHALL return a Settings object in which every field is valid and inside its range, and SHALL not throw.
10. FOR ALL valid Settings, serialising then reading back SHALL produce equal Settings (round trip).
11. THE Settings_Store SHALL import no code from `src/ui` and SHALL be used by other code through its interface.

### Requirement 10: Settings apply at once

**User Story:** As an operator, I want each change to take effect straight away, so that I see and hear what I chose.

#### Acceptance Criteria

1. WHEN a setting changes, THE Settings_Store SHALL write the new Settings before the next animation frame.
2. WHEN the Theme setting changes, THE App SHALL apply the matching theme class to the document root within one animation frame.
3. WHILE the Theme setting is empty, THE App SHALL use High contrast when `prefers-contrast: more` matches, otherwise Paper when `prefers-color-scheme: light` matches, otherwise Telegraph.
4. WHEN the reduced motion setting changes, THE App SHALL apply or remove Reduced_Motion on every screen within one animation frame.
5. WHEN the enabled sources, keying mode or keyboard switch keys change, THE App SHALL pass them to the Switch_Hub through `setEnabledSources`, `setSwitchingMode` and `setKeyboardConfig`.
6. WHEN a timing setting changes, THE Session SHALL use the new configured timing for every Switch_Source.
7. WHEN the unit changes, THE Session SHALL reset the adaptive state of every Switch_Source from the new configuration.
8. WHEN the voice, rate or pitch changes, THE Speaker SHALL use the new value for the next utterance.
9. WHEN the Sound_Mode or volume changes, THE Sound_Service SHALL use the new value for the next sound, and SHALL keep the alarm at full gain.
10. WHEN the App starts, THE App SHALL apply the stored Settings to the Switch_Hub, Session, Speaker, Sound_Service, Haptics, theme class, text size and Reduced_Motion before the first screen accepts a press.

### Requirement 11: Settings_Screen switch path

**User Story:** As an operator, I want to move through the settings with my one switch, so that I can set up Sounder without help.

#### Acceptance Criteria

1. WHEN the Settings_Screen is shown, THE Settings_Screen SHALL list Input, Timing, Voice, Sound, Display, Data and Back, with Input highlighted.
2. WHEN a Setting_Group is chosen, THE Settings_Screen SHALL show that group's Setting_Rows followed by Back, with the first row highlighted.
3. WHILE a Scan_List on the Settings_Screen is shown, WHEN a Tap occurs, THE Settings_Screen SHALL move the highlight to the next item, wrapping after the last item.
4. WHILE a Scan_List on the Settings_Screen is shown, WHEN a Hold occurs, THE Settings_Screen SHALL choose the highlighted item.
5. WHEN Back is chosen or a Long_Hold occurs in a Setting_Group, THE Settings_Screen SHALL show the group list with that group highlighted.
6. WHEN Back is chosen or a Long_Hold occurs in the group list, THE App SHALL show the Compose_Screen.
7. WHEN a Choice_Row is chosen, THE Settings_Screen SHALL show its Option_List with the current option highlighted, followed by Back.
8. WHEN an option is chosen in an Option_List, THE Settings_Store SHALL store that option, and THE Settings_Screen SHALL return to the Setting_Group with the Choice_Row highlighted.
9. WHEN Back is chosen or a Long_Hold occurs in an Option_List, THE Settings_Screen SHALL return to the Setting_Group with the Choice_Row highlighted and the setting unchanged.
10. WHEN a Toggle_Row other than a Switch_Source row is chosen, THE Settings_Store SHALL store the other value, and THE Settings_Screen SHALL keep the Toggle_Row highlighted.
11. WHEN the highlight moves or a list opens, THE Settings_Screen SHALL announce the list title, the highlighted label and its current value through a Live_Region.
12. WHEN a setting changes, THE Settings_Screen SHALL announce the setting and its new value through a Live_Region and THE Sound_Service SHALL play the "item chosen" Cue.
13. THE Settings_Screen SHALL classify each Press with the same Effective_Timing for the Press's source that the Compose_Screen uses, and SHALL leave the adaptive state unchanged.
14. THE Settings_Screen SHALL stay open with its highlight in place until the operator acts, with no timer that moves the highlight or leaves a list.

### Requirement 12: Number_Editor

**User Story:** As an operator, I want to change a number by stepping through its values, so that I need only my switch.

#### Acceptance Criteria

1. WHEN a Number_Row is chosen, THE Settings_Screen SHALL open the Number_Editor with the pending value equal to the current value.
2. WHILE the Number_Editor is open, WHEN a Tap occurs, THE Value_Stepper SHALL set the pending value to the next value of the Step_Set, and to the first value after the last.
3. WHILE the Number_Editor is open, WHEN a Hold occurs, THE Settings_Store SHALL store the pending value and THE Settings_Screen SHALL return to the Setting_Group with the Number_Row highlighted.
4. WHILE the Number_Editor is open, WHEN a Long_Hold occurs, THE Settings_Screen SHALL return to the Setting_Group with the Number_Row highlighted and the setting unchanged.
5. WHILE the Number_Editor is open, THE Settings_Screen SHALL classify each Press with the Effective_Timing in effect when the Number_Editor opened.
6. WHILE the Number_Editor is open, THE Settings_Screen SHALL show the setting's label, the pending value in large type, the range in text (for example "4 to 20 units") and the Value_Ruler.
7. WHILE the Number_Editor is open, THE Hold_Meter SHALL label its zones "Step", "Confirm" and "Cancel".
8. WHEN the pending value changes, THE Settings_Screen SHALL announce the new pending value through a Live_Region.
9. IF the stored value lies between two values of the Step_Set, THEN THE Value_Stepper SHALL move to the next value above it on the first Tap.
10. FOR ALL Number_Rows, starting values and numbers of Taps, THE Value_Stepper SHALL return a value inside the Step_Set.
11. FOR ALL Number_Rows and starting values in the Step_Set, n Taps on a Step_Set of n values SHALL return the starting value.

### Requirement 13: Step_Sets and Safe_Timing

**User Story:** As an operator, I want each number to move in sensible steps within the limits in the engine, so that I can reach any useful value.

#### Acceptance Criteria

1. THE Step_Set for unit SHALL be the units for 1 to 20 words per minute, each `1200 / wpm` ms, in order of rising words per minute.
2. THE Step_Set for long hold SHALL be 4 to 20 units in steps of 1.
3. THE Step_Set for letter pause SHALL be 2 to 12 units in steps of 1.
4. THE Step_Set for word pause SHALL be 6 to 30 units in steps of 1, followed by Off.
5. THE Step_Set for minimum press SHALL be 0 to 500 ms in steps of 10 ms, without the values that break Safe_Timing for the current unit.
6. THE Step_Set for text size SHALL be 100 to 200 percent in steps of 10.
7. THE Step_Sets for voice rate and voice pitch SHALL each be 0.5 to 2.0 in steps of 0.1.
8. THE Step_Set for volume SHALL be 0 to 100 percent in steps of 10.
9. THE timing Step_Sets SHALL take their limits from the ranges that `clampTimingConfig` enforces, so that every timing Step_Set value is unchanged by `clampTimingConfig`.
10. IF a confirmed unit would break Safe_Timing for the current minimum press, THEN THE Settings_Store SHALL lower the minimum press to the largest minimum press Step_Set value that keeps Safe_Timing, and THE Settings_Screen SHALL announce the new minimum press.
11. FOR ALL Settings produced by the Settings_Screen, THE timing SHALL meet Safe_Timing.

### Requirement 14: Changes that could lose the switch

**User Story:** As an operator, I want a change to my switch or my timing checked before it sticks, so that I can never lock myself out.

#### Acceptance Criteria

1. IF the operator chooses to turn off the Switch_Source that delivered the choosing Press, THEN THE Settings_Screen SHALL treat the row as an Unavailable_Item with the reason "You are using this switch. Turn it off from another switch."
2. WHEN a change to the keying mode, the enabled sources or a keyboard switch key is chosen, THE Settings_Screen SHALL show a Switch_Check with one line of instruction saying which presses keep the change.
3. WHILE a Switch_Check is shown, THE Switch_Hub SHALL deliver presses from both the current and the proposed configuration.
4. WHILE a Switch_Check for two-switch mode is shown, WHEN a Tap from the dot switch and then a Hold from the dash switch occur, THE Settings_Store SHALL store two-switch mode.
5. WHILE a Switch_Check for one-switch mode or for a new keyboard switch key is shown, WHEN a Hold from the proposed switch occurs, THE Settings_Store SHALL store the change.
6. WHILE a Switch_Check is shown, WHEN a Long_Hold from the current configuration occurs, THE Settings_Screen SHALL leave the Settings unchanged and return to the Input group.
7. WHEN a change to unit, long hold or minimum press is confirmed, or learned timing is reset, THE Settings_Screen SHALL show a Timing_Check with "Keep new timing" highlighted, and SHALL classify its Presses with the new timing.
8. WHEN "Keep new timing" is chosen in a Timing_Check, THE Settings_Store SHALL keep the change.
9. WHEN "Undo" is chosen or a Long_Hold occurs in a Timing_Check, THE Settings_Store SHALL restore the previous timing values and the previous adaptive state.
10. THE Switch_Check and the Timing_Check SHALL stay shown until the operator acts, with no timer.

### Requirement 15: Input group

**User Story:** As a helper, I want to choose which switches work and how, so that Sounder fits the operator's switch.

#### Acceptance Criteria

1. THE Input group SHALL list Keyboard, Screen key and Game controller as Toggle_Rows showing On or Off, a Keying Choice_Row (One switch, Two switches), the switch key rows, and Back.
2. WHILE the keying mode is one-switch, THE Input group SHALL show one Switch key row; WHILE the keying mode is two-switch, THE Input group SHALL show a Dot key row and a Dash key row.
3. THE switch key rows SHALL show the key as a readable name, for example "Space" or "F".
4. WHEN a switch key row is chosen, THE Settings_Screen SHALL start Key_Capture with the instruction "Press the key you want to use. Long hold your switch to cancel."
5. WHILE Key_Capture is active, WHEN a key other than the current switch keys is pressed and released, THE Settings_Screen SHALL show a Switch_Check for that key.
6. IF the captured key is Tab, Escape, Enter or the key of the other switch, THEN THE Settings_Screen SHALL keep Key_Capture active and show the reason in one line, for example "Enter is kept for the Stop alarm button. Choose another key."
7. WHILE the Keyboard source is off, THE Input group SHALL show the switch key rows as Unavailable_Items with the reason "Turn Keyboard on first."

### Requirement 16: Timing group

**User Story:** As an operator, I want to set my own timing, so that Sounder reads my presses at my pace.

#### Acceptance Criteria

1. THE Timing group SHALL list Unit, Long hold, Letter pause, Word pause and Minimum press as Number_Rows, Adaptive timing as a Toggle_Row, Reset learned timing as an Action_Row, and Back.
2. THE Timing group SHALL show, above its rows, the line "Sounder learns your rhythm, but never makes the pauses shorter than these settings."
3. THE Unit row SHALL show its value in words per minute and milliseconds, for example "5 wpm · 240 ms".
4. THE Long hold, Letter pause and Word pause rows SHALL show their value in units and in milliseconds at the configured unit, and THE Word pause row SHALL show "Off" when off.
5. WHILE the Number_Editor is open for a timing row, THE Settings_Screen SHALL show the Timing_Preview with its zone boundaries at the pending value, and SHALL update the Timing_Preview within one animation frame of each step.
6. WHEN Reset learned timing is chosen, THE Session SHALL reset the adaptive state of every Switch_Source from the configured timing, followed by a Timing_Check.
7. WHILE adaptive timing is off, THE Session SHALL keep the adaptive state of every Switch_Source empty, so that Effective_Timing equals the configured timing.

### Requirement 17: Voice group

**User Story:** As an operator, I want to choose how my voice sounds, so that it feels like mine.

#### Acceptance Criteria

1. THE Voice group SHALL list Voice as a Choice_Row, Rate and Pitch as Number_Rows, Test voice as an Action_Row, and Back.
2. THE Voice Option_List SHALL list "Browser default" first, then every voice the Speaker reports, each labelled with its name and language, then Back.
3. WHEN Test voice is chosen, THE Speaker SHALL speak the sample sentence "This is how I sound." with the current voice, rate and pitch.
4. WHEN Test voice is chosen, THE Conversation_Log SHALL stay unchanged.
5. IF `isAvailable()` of the Speaker is false, THEN THE Voice group SHALL show Voice and Test voice as Unavailable_Items with the reason "This device has no speech voices.", and SHALL show that line persistently above the rows.

### Requirement 18: Sound group and vibration

**User Story:** As an operator, I want to choose the press sound, its volume and a vibration, so that I can feel and hear each press the way that suits me.

#### Acceptance Criteria

1. THE Sound group SHALL list Sound as a Choice_Row (Tone, Sounder, Off), Volume as a Number_Row, Vibration as a Toggle_Row, and Back.
2. WHERE the device does not provide the Vibration API, THE Sound group SHALL leave out the Vibration row.
3. WHEN an option in the Sound Option_List is highlighted, THE Sound_Service SHALL play a sample of that Sound_Mode's down and up sound at the current volume.
4. WHILE vibration is on, WHEN a switch down arrives, THE Haptics SHALL request a 10 ms pulse.
5. WHILE vibration is on, WHEN a Committed_Letter is produced, THE Haptics SHALL request a 30 ms pulse.
6. IF three pulses have started in the previous 1000 ms, THEN THE Pulse_Limiter SHALL drop the next pulse.
7. WHILE the Alarm is active, THE Haptics SHALL request no pulse.
8. WHILE vibration is off, THE Haptics SHALL request no pulse.
9. FOR ALL sequences of pulse requests with non-decreasing timestamps, THE Pulse_Limiter SHALL let through no more than three pulses in any window of 1000 ms.
10. THE Haptics SHALL take every timestamp from the injected Clock and SHALL reach the Vibration API only through its interface.

### Requirement 19: Display group

**User Story:** As a partner and an operator, I want to choose the theme, the text size and the motion, so that the screen is readable in our room.

#### Acceptance Criteria

1. THE Display group SHALL list Theme and Reduced motion as Choice_Rows, Text size as a Number_Row, and Back.
2. THE Theme Option_List SHALL list Telegraph, High contrast, Paper and Back.
3. THE Theme Option_List SHALL show, beside each theme label, a Swatch of four chips drawn in that theme's background, text, brass and signal colours, whatever the current Theme.
4. WHILE the Theme setting is empty, THE Theme row SHALL show the theme in use followed by "(system)".
5. WHILE the Number_Editor is open for Text size, THE Settings_Screen SHALL show the sample line "Sample: I would like some water." at the pending size.
6. WHEN the text size is stored, THE Compose_Screen, the Phrases_Screen, the Guide and the Lessons SHALL render the message, log, phrase and instruction text at the stored size.
7. THE Reduced motion Option_List SHALL list Follow system, On, Off and Back.

### Requirement 20: Data group

**User Story:** As a helper, I want to clear the operator's data with a check first, so that nothing is lost by mistake.

#### Acceptance Criteria

1. THE Data group SHALL list Clear conversation log, Clear learned words and Reset everything as Action_Rows, and Back.
2. WHEN a Data Action_Row is chosen, THE Settings_Screen SHALL show a Confirmation_Step with Cancel highlighted, then the confirm item.
3. WHEN the confirm item is chosen for Clear conversation log, THE Session SHALL empty the Conversation_Log and keep the Message.
4. WHEN the confirm item is chosen for Clear learned words, THE vocabulary store SHALL forget every learned word and word pair and keep the operator's shorthand.
5. THE Confirmation_Step for Reset everything SHALL be titled "Reset everything? Your switch and timing settings stay, so you can keep using Sounder."
6. WHEN the confirm item is chosen for Reset everything, THE App SHALL reset the Voice, Sound and Display settings to their defaults, the learned words, the phrases to the default phrases, the Learn_Progress and the Welcome_Choice, and SHALL empty the Conversation_Log.
7. WHEN the confirm item is chosen for Reset everything, THE Settings_Store SHALL keep the Input and Timing settings and THE Session SHALL keep the adaptive state.
8. WHEN a Data action finishes, THE Settings_Screen SHALL return to the Data group with the same row highlighted and SHALL announce what was done through a Live_Region.
9. WHEN Cancel is chosen or a Long_Hold occurs in a Confirmation_Step, THE Settings_Screen SHALL return to the Data group with the same row highlighted and the data unchanged.

### Requirement 21: Settings design

**User Story:** As a partner, I want Settings to look like part of the same instrument as Compose, so that it feels calm and is readable across the room.

#### Acceptance Criteria

1. THE Settings_Screen SHALL use the same Header, Content_Column, spacing scale, type scale, Scan_Highlight and focus treatment as the Compose_Screen, with the title "Settings" and the group name as a subtitle.
2. THE Settings_Screen SHALL show each Setting_Row's label on the left in Atkinson Hyperlegible and its current value on the right in IBM Plex Mono.
3. THE Value_Ruler SHALL draw one tick per Step_Set value, or one tick per ten values with a longer tick at each tenth when the Step_Set has more than 30 values, with a `--brass` marker at the pending value and the minimum and maximum labelled at the ends.
4. THE Settings_Screen SHALL render no `input`, `select` or `textarea` element and no native range control.
5. THE Settings_Screen SHALL show the Brass_Key and Hold_Meter at the bottom, with Hold_Meter zones labelled "Next", "Choose" and "Back" outside the Number_Editor.
6. WHEN the highlight moves to an item outside the visible list area, THE Settings_Screen SHALL bring the whole item into view with no pointer or scroll input.
7. THE Settings_Screen SHALL use colour tokens from `src/ui/theme.css` and no literal colour values, except the Swatch, which takes its values from the theme definitions.
8. WHILE Reduced_Motion is in effect, THE Settings_Screen SHALL move the Value_Ruler marker in steps with no transition.

### Requirement 22: About_Screen

**User Story:** As a partner or a helper, I want to read what Sounder is and what it promises, so that I can trust it.

#### Acceptance Criteria

1. THE About_Screen SHALL show the title "About Sounder" in Fraunces.
2. THE About_Screen SHALL show the story in three short lines: Morse code left maritime service in 1999; it is still the only way of writing that needs just one button; Sounder brings it back as a voice.
3. THE About_Screen SHALL show the Timeline as a thin horizontal rule with three marks and their captions: 1844, Samuel Morse sends "What hath God wrought" from Washington to Baltimore; 1999, Morse leaves maritime distress service; Today, Sounder.
4. THE About_Screen SHALL show the disclaimer "Sounder is not a medical device. Do not rely on it as the only way to call for help."
5. THE About_Screen SHALL show the privacy promise "Everything you write stays on this device. Sounder sends nothing over the network."
6. THE About_Screen SHALL show the licence name from `package.json` and the credits for every font and data file in `NOTICE.md`, each with its source and licence.
7. THE About_Screen SHALL show the app version from `package.json`, set at build time.
8. THE About_Screen SHALL offer as scan items Story, Timeline, Not a medical device, Privacy, Licence and credits, Version and Back, with Story highlighted first.
9. WHEN the highlight moves to an About section, THE About_Screen SHALL bring the whole section into view and announce its heading through a Live_Region.
10. WHEN Back is chosen or a Long_Hold occurs on the About_Screen, THE App SHALL show the Compose_Screen.
11. THE About_Screen SHALL render body text in Atkinson Hyperlegible and SHALL use colour tokens only.
12. THE About_Screen SHALL show the Brass_Key and Hold_Meter at the bottom, as the Settings_Screen does.

### Requirement 23: Welcome_Choices

**User Story:** As a new operator, I want to choose between talking straight away and learning first, so that I start the way that suits me.

#### Acceptance Criteria

1. THE Welcome_Screen SHALL keep its current content and layout.
2. WHEN the first Press of the page begins on the Welcome_Screen, THE App SHALL record its Switch_Source as the Active_Source and start the audio context.
3. WHEN that first Press ends while no Welcome_Choice is stored, THE App SHALL show Welcome_Choices with Start talking highlighted.
4. WHEN that first Press ends while a Welcome_Choice is stored, THE App SHALL show the Compose_Screen.
5. THE Welcome_Choices SHALL show two large, clearly separated cards: "Start talking" with the line "Go to Compose and start writing.", and "Learn Morse first" with the line "A one-minute guide to your first letters.", followed by a Back item.
6. THE Welcome_Choices SHALL show which switch was detected, for example "Using: Keyboard".
7. WHEN Start talking is chosen, THE App SHALL store the Welcome_Choice and show the Compose_Screen.
8. WHEN Learn Morse first is chosen, THE App SHALL store the Welcome_Choice and show the Guide.
9. WHEN Back is chosen or a Long_Hold occurs in the Welcome_Choices, THE App SHALL show the Welcome_Screen.
10. THE Welcome_Choices SHALL use the Scan_Highlight and the Brass_Key and Hold_Meter of the other scan-list screens.
11. THE Welcome_Choice SHALL persist under `sounder:v1:welcome` with a version number and a migration function, and a malformed stored value SHALL count as no Welcome_Choice.

### Requirement 24: Guide (the first minute)

**User Story:** As a new operator, I want to be walked through my first letters, so that I can say something within a minute without memorising Morse.

#### Acceptance Criteria

1. THE Guide SHALL run these Guide_Steps in order: make a dot; make a dash; key E; key T; key H then I; hear "Hi" spoken.
2. WHILE a Guide_Step is shown, THE Guide SHALL show one instruction in large type, at no less than 28 px on a phone viewport scaled by the text size setting.
3. WHILE a keying Guide_Step is shown, THE Guide SHALL show the Morse_Tree with the Target_Path lit, and the Hold_Meter with zones "Dot", "Dash" and "Back".
4. WHEN the make a dot step receives a dot element, THE Guide SHALL advance to the next step.
5. WHEN the make a dash step receives a dash element, THE Guide SHALL advance to the next step.
6. WHILE the make a dash step is shown, THE Guide SHALL show the instruction "Hold until the meter reaches Dash, then let go."
7. WHEN a letter step receives the Target_Letter as a Committed_Letter, THE Guide SHALL advance to the next letter or step.
8. IF a letter step receives a Committed_Letter other than the Target_Letter, or a rejected sequence, THEN THE Guide SHALL keep the same Target_Letter, light the Target_Path again and show "That was <letter>. Follow the lit path to <target>."
9. WHEN a Guide_Step starts, THE Guide SHALL start the Keyer with no pending sequence.
10. WHEN H and then I have been committed, THE Speaker SHALL speak "Hi" and THE Guide SHALL show "You said Hi." with the list Start talking, Lessons and Close, with Start talking highlighted.
11. WHEN Start talking is chosen at the end of the Guide, THE App SHALL show the Compose_Screen.
12. WHEN Lessons is chosen at the end of the Guide, THE App SHALL show the Lesson_List.
13. WHEN Close is chosen at the end of the Guide or a Long_Hold occurs in any Guide_Step, THE App SHALL show the screen the Guide was opened from, with the Compose_Screen in place of the Welcome_Choices.
14. THE Guide SHALL show no timer, no score and no failure message, and SHALL advance only on the operator's presses.
15. WHEN a Guide_Step changes, THE Guide SHALL announce the new instruction through a Live_Region.
16. WHEN the SOS code is keyed in a Guide_Step as one unbroken sequence, THE App SHALL raise the Alarm, as it does from Compose.

### Requirement 25: Lesson_List

**User Story:** As an operator, I want to see the lessons and which I have done, so that I can choose what to practise.

#### Acceptance Criteria

1. WHEN the Lesson_List is shown, THE Lesson_List SHALL list a First minute card, Lesson cards 1 to 6 and Back, with the first unfinished Lesson highlighted, or the First minute card when every Lesson is finished.
2. THE Lesson_Card SHALL show the lesson number, its letters in IBM Plex Mono, and the Stamp when the Lesson is finished.
3. THE Lesson_Card for a Lesson in progress SHALL show how far the operator got in text, for example "3 of 6".
4. WHEN a Lesson_Card is chosen, THE App SHALL show that Lesson, resuming at the saved position for a Lesson in progress and starting at the first letter otherwise.
5. WHEN the First minute card is chosen, THE App SHALL show the Guide.
6. WHEN Back is chosen or a Long_Hold occurs in the Lesson_List, THE App SHALL show the Compose_Screen.
7. THE Lesson_List SHALL use the Header with the title "Learn", the Scan_Highlight, and the Brass_Key and Hold_Meter of the other scan-list screens.

### Requirement 26: Lessons

**User Story:** As an operator, I want short lessons that add the most used letters first, so that I learn the code a few letters at a time.

#### Acceptance Criteria

1. THE Lessons SHALL introduce these letters, in this order: Lesson 1 E T; Lesson 2 A O I N; Lesson 3 S H R D; Lesson 4 L U C M; Lesson 5 W F G Y P B; Lesson 6 V K J X Q Z.
2. THE Lesson SHALL ask for each of its letters once in the listed order, then for two practice words, letter by letter.
3. THE practice words of a Lesson SHALL use only letters of that Lesson and earlier Lessons, and SHALL be words in the bundled word list.
4. WHILE a Lesson asks for a Target_Letter, THE Lesson SHALL show the Target_Letter very large, its code beneath it drawn as circles and bars, the Morse_Tree with the Target_Path lit, and the Hold_Meter with zones "Dot", "Dash" and "Back".
5. WHILE a Lesson asks for a practice word, THE Lesson SHALL show the whole word with the letters already keyed marked in text and the Target_Letter emphasised.
6. WHEN the Target_Letter is committed, THE Lesson_Engine SHALL advance to the next Target_Letter and THE Lesson SHALL save the new position in the Learn_Progress.
7. IF a Committed_Letter other than the Target_Letter, a command or a rejected sequence is produced, THEN THE Lesson_Engine SHALL keep the same Target_Letter and THE Lesson SHALL light the Target_Path again and show "That was <letter>. Follow the lit path to <target>."
8. WHEN the last letter of the second practice word is committed, THE Lesson_Engine SHALL mark the Lesson finished, THE Learn_Progress SHALL record it, and THE App SHALL show the Lesson_List with that Lesson_Card highlighted and its Stamp shown.
9. WHEN a Lesson is finished, THE Lesson SHALL announce "Lesson <n> done" through a Live_Region, and SHALL show no score, no confetti and no sound beyond the usual "letter committed" Cue.
10. WHEN a Long_Hold occurs in a Lesson, THE Lesson SHALL save the position in the Learn_Progress and THE App SHALL show the Lesson_List with that Lesson_Card highlighted.
11. WHEN a finished Lesson is chosen again, THE Lesson SHALL start at its first letter and THE Lesson_Card SHALL keep its Stamp.
12. THE Lesson SHALL ignore word pauses and SHALL show no timer and no score.
13. WHEN the SOS code is keyed in a Lesson as one unbroken sequence, THE App SHALL raise the Alarm, as it does from Compose.
14. WHEN the Target_Letter changes, THE Lesson SHALL announce the Target_Letter and its code in words, for example "E: dot", through a Live_Region.

### Requirement 27: Lesson_Engine

**User Story:** As a maintainer, I want the lesson rules in a pure reducer, so that they can be proved with properties.

#### Acceptance Criteria

1. THE Lesson_Engine SHALL be a pure reducer with no React, DOM, storage, clock or randomness, and SHALL return a valid state for any event in any state.
2. FOR ALL Guide and Lesson states and all Committed_Letters, THE Lesson_Engine SHALL advance the position if and only if the Committed_Letter equals the Target_Letter.
3. FOR ALL sequences of events, THE Lesson_Engine SHALL reach only states that offer a way back through a Long_Hold.
4. FOR ALL sequences of events, THE Lesson_Engine position SHALL stay between the first letter and the end of the Lesson or Guide, and SHALL never decrease except on restarting a finished Lesson.
5. FOR ALL Lessons, the list of Target_Letters SHALL be the Lesson's letters in order followed by the letters of its two practice words.

### Requirement 28: Learn_Progress persistence

**User Story:** As an operator, I want my lesson progress kept, so that I can carry on another day.

#### Acceptance Criteria

1. THE Learn_Progress SHALL persist under `sounder:v1:learn` with a version number and a migration function.
2. WHEN no stored Learn_Progress exists, THE Learn_Progress SHALL start with no finished Lesson and no position.
3. IF a stored entry names an unknown Lesson or a position outside its Lesson, THEN THE Learn_Progress SHALL drop that entry and keep the rest.
4. IF writing to localStorage fails, THEN THE Learn_Progress SHALL keep the progress in memory, and THE Lesson_List SHALL show a persistent line saying that progress cannot be saved on this device.
5. FOR ALL stored values, reading the Learn_Progress SHALL return valid progress and SHALL not throw.
6. FOR ALL valid Learn_Progress values, serialising then reading back SHALL produce an equal value (round trip).

### Requirement 29: Learn design

**User Story:** As an operator, I want learning to feel like a telegraph school, so that it is calm and dignified.

#### Acceptance Criteria

1. THE Guide and the Lessons SHALL show the Target_Letter in IBM Plex Mono capitals at no less than 96 px on a 360 by 640 viewport, with its code beneath drawn as circles for dots and bars for dashes, and no punctuation characters for the code.
2. THE Stamp SHALL be a small inked mark drawn in `--brass` with the visible text "Done", placed on the Lesson_Card.
3. THE Guide and the Lessons SHALL use the same Header, Content_Column, spacing scale, type scale and focus treatment as the Compose_Screen.
4. THE Guide and the Lessons SHALL use `--signal` only for the lit Target_Path, the Hold_Meter fill and the current element.
5. WHILE Reduced_Motion is in effect, THE Guide and the Lessons SHALL light the Target_Path and change steps with no transition.

### Requirement 30: Shared screen rules for the new screens

**User Story:** As a partner, I want every new screen to look and behave like Compose, so that Sounder reads as one instrument.

#### Acceptance Criteria

1. THE Settings_Screen, About_Screen, Welcome_Choices, Guide, Lesson_List and Lessons SHALL render correctly in the Telegraph, High contrast and Paper Themes, using colour tokens only.
2. THE new screens SHALL render body and value text with a contrast ratio of at least 4.5:1 and the message, instruction and Target_Letter text with at least 7:1 in every Theme.
3. THE new screens SHALL show the Brass_Key filling at least one third of the viewport height at a 360 by 640 viewport.
4. WHEN a switch down or up arrives on a new screen, THE screen SHALL show the Brass_Key moving within one animation frame, and THE Sound_Service SHALL play the switch sound of the current Sound_Mode.
5. THE new screens SHALL show no text truncated at 360 by 640, 390 by 844 and 1280 by 800 viewports.
6. THE new screens SHALL take every timestamp from the injected Clock and every frame from the injected Scheduler.
7. THE new screens SHALL keep the layering in `structure.md`: Settings, Learn and About logic in plain TypeScript modules with tests, and React components that render and forward events only.
8. THE new screens SHALL show every icon or mark that carries meaning with a text label.

### Requirement 31: Property tests

**User Story:** As a maintainer, I want the core rules proved over arbitrary inputs, so that the settings and lessons cannot drift.

#### Acceptance Criteria

1. THE test suite SHALL include a fast-check property that the Settings_Migration from any stored value with any earlier version returns valid current Settings (Requirement 9.9).
2. THE test suite SHALL include fast-check properties that every stepped value stays inside its Step_Set and wraps (Requirements 12.10 and 12.11).
3. THE test suite SHALL include fast-check properties that the Lesson_Engine accepts exactly the Target_Letter and never reaches a state with no way back (Requirements 27.2 and 27.3).
4. THE test suite SHALL include fast-check properties for the Pulse_Limiter (Requirement 18.9), Safe_Timing (Requirement 13.11) and the Learn_Progress round trip (Requirement 28.6).
5. THE property tests SHALL sit next to the code they test in files named `*.property.test.ts`.

### Requirement 32: End-to-end and accessibility tests

**User Story:** As a maintainer, I want the new flows driven with the switch alone, so that the one-switch rule is proved in a browser.

#### Acceptance Criteria

1. THE e2e suite SHALL drive every new flow with Space keydown and keyup events only, using the Fake_Clock.
2. THE e2e suite SHALL change the Theme to High contrast through Settings, check that the High contrast theme class applies, reload the page, and check that the High contrast theme class still applies.
3. THE e2e suite SHALL complete the Guide from Welcome_Choices to "You said Hi." and check that "Hi" was spoken through the fake `speechSynthesis`.
4. THE e2e suite SHALL open the About_Screen from the More_List and check that the disclaimer and version are shown.
5. THE e2e suite SHALL run axe with the colour contrast rule on the Settings_Screen, the About_Screen, the Welcome_Choices and a Lesson, in each of the three Themes, and SHALL report no violations.

### Requirement 33: Screenshots and design review

**User Story:** As a judge or a maintainer, I want screenshots of every new screen, so that the design can be checked against the design language.

#### Acceptance Criteria

1. THE Screenshot_Set SHALL include the Welcome_Choices, the Settings group list, one Setting_Group, the Number_Editor with the Value_Ruler, the Theme Option_List with Swatches, the Text size sample, the Timing_Preview, a Confirmation_Step, the About_Screen, the Lesson_List with a Stamp, a Lesson, and the end of the Guide.
2. THE Screenshot_Set SHALL show each of those states in the Telegraph, High contrast and Paper Themes at 360 by 640, 390 by 844 and 1280 by 800 viewports.
3. WHEN the Screenshot_Set has been taken, THE design review SHALL critique each screenshot against `design-language.md` (alignment, spacing rhythm, type hierarchy, contrast, one focal point, nothing cramped or empty), fix what is off, and record the findings and fixes in the Build_Log.

### Requirement 34: README

**User Story:** As a reader, I want the README to describe the new screens, so that it matches the app.

#### Acceptance Criteria

1. THE `README.md` file SHALL describe Settings, About, the Welcome_Choices, the Guide and the Lessons, including how each is reached with the switch.
2. THE `README.md` file SHALL describe only features that exist in the app.

### Requirement 35: Regression and project constraints

**User Story:** As a maintainer, I want the existing behaviour and limits kept, so that this feature breaks nothing.

#### Acceptance Criteria

1. WHEN the feature is finished, THE repository SHALL pass `npm run check` (with the Format_Check) and `npm run test:e2e`.
2. THE feature SHALL keep every existing test, and SHALL change one only where this spec changes the behaviour it checks, with the change recorded in the Build_Log.
3. THE feature SHALL make no network request at runtime and SHALL add no runtime dependency.
4. THE initial JavaScript SHALL stay under 200 kB gzipped.
5. WHEN a task of this spec is finished, THE Build_Log SHALL gain one row for that task, and THE tasks file SHALL show the task ticked.
