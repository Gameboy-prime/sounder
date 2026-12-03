# Requirements Document

## Introduction

The Compose screen is where the operator keys Morse code with one switch and Sounder speaks the message aloud. This spec delivers five parts: the Composer (a pure reducer in `src/compose`), the Speaker and Sound services (in `src/speech`, behind small interfaces), the wiring between the switch hub and the engine, the Compose screen itself (in `src/ui/compose`), and the tests.

The spec uses `src/engine` and `src/input` as they are and does not change their behaviour. The alarm itself, suggestions, shorthand, quick phrases, the settings screens and the learn screen belong to later specs. This spec exposes the extension points those specs need: an alarm event, a menu item registry and an empty suggestion strip.

Every requirement follows `one-switch.md`: each feature is reachable and completable with switch down and switch up only.

### Switch path for Compose

- **Reach**: the Welcome screen moves to Compose on the first press of any switch. That press is not keyed.
- **Move and act**: while the action menu is closed, presses are keyed as Morse. A long hold opens the action menu.
- **Menu**: tap moves to the next item, hold chooses the highlighted item, long hold closes the menu.
- **Leave**: leaving Compose for other screens is added by later specs as menu items in the registry.

## Glossary

- **Composer**: the pure reducer module in `src/compose` that applies Keyer outputs and commands to the Composer_State.
- **Composer_State**: the record holding the current message, the Conversation_Log and the Tape_History.
- **Message**: the text being composed and not yet spoken.
- **Conversation_Log**: the ordered list of spoken messages, each with its text and a timestamp.
- **Tape_History**: the ordered list of tape entries: inked elements, committed letters and rejected sequences, each with a timestamp.
- **Keyer**: the engine reducer `keyerReduce` that turns switch events into Keyer outputs.
- **Keyer_Output**: one of the engine outputs `element`, `character`, `space`, `command`, `long-hold` or `rejected`.
- **Command_Code**: one of the engine command codes `cmd:space`, `cmd:delete-char`, `cmd:delete-word`, `cmd:speak` and `cmd:alarm`.
- **Sentence_Case**: the rule that the first letter of the Message, the first letter after the text ". ", "? " or "! ", and every Pronoun_I are upper case, and every other letter is lower case. Sentence_Case decides each letter from the lower-case form of the Message, so the case the letters had before does not matter.
- **Word_Boundary**: the start or end of the Message, or any character that is not a letter, a digit or an apostrophe.
- **Pronoun_I**: a letter "i" (in either case) that is at the start of the Message or follows a character that is not a letter or digit, and whose following characters up to the next Word_Boundary are exactly one of: nothing, "'", "'m", "'l", "'ll", "'v", "'ve" or "'d". This covers the pronoun I and the contractions I'm, I'll, I've and I'd. The incomplete forms "'", "'l" and "'v" are included so that the capital does not flicker while a contraction is being keyed. A lone "i" at the end of the Message is a Pronoun_I; it becomes lower case again when a letter or digit is keyed after it ("i" then "t" gives "it").
- **Speaker**: the interface in `src/speech` with `speak(text)`, `cancel()`, `isAvailable()` and `voices`, implemented with `speechSynthesis`.
- **Fake_Speaker**: a test implementation of the Speaker that records every text it receives.
- **Sound_Service**: the interface in `src/speech` that produces sidetone, sounder and cue sounds through the Web Audio API.
- **Sound_Mode**: the setting with the values `tone`, `sounder` and `off`.
- **Cue**: a short, quiet sound with a matching visual cue. The Cues are letter committed, sequence rejected, menu opened and item chosen.
- **Compose_Controller**: the wiring module (a hook in `src/ui/compose` or a module in `src/app`) that connects the Switch_Hub, the Keyer, the Scan reducer, the Composer, the Speaker and the Sound_Service.
- **Switch_Hub**: the object created by `createSwitchHub` in `src/input`.
- **Compose_Settings_Store**: the persisted Zustand store holding Sound_Mode, voice, text size and keying mode under the `sounder:v1` namespace.
- **Compose_Screen**: the React screen in `src/ui/compose`.
- **Brass_Key**: the large on-screen control that is the pointer switch target.
- **Hold_Meter**: the meter that fills while the switch is down and marks the zones dot, dash and menu.
- **Letter_Pause_Ring**: the small ring beside the current sequence that drains while the Keyer waits to commit a letter.
- **Tape**: the paper strip that shows the recent Tape_History.
- **Morse_Tree**: the SVG binary tree with the root at the top, dot to the left and dash to the right.
- **Action_Menu**: the scan list opened by a long hold.
- **Menu_Item_Registry**: the ordered collection of Action_Menu items that later specs extend.
- **Confirmation_Step**: a second Action_Menu list asking the operator to confirm a destructive action, with a confirm item and a cancel item.
- **Live_Region**: a polite `aria-live` region.
- **Active_Source**: the switch source (`keyboard`, `pointer`, `gamepad` or `blink`) that produced the most recent switch event.
- **Effective_Timing**: the result of `effectiveTiming(config, adaptive)` for one switch source.
- **Reduced_Motion**: the state in which `prefers-reduced-motion` is set or the in-app reduced motion setting is on.
- **Fake_Clock**: the test clock that supplies timestamps and frames in end-to-end tests.

## Requirements

### Requirement 1: Composer state and character entry

**User Story:** As an operator, I want each decoded letter added to my message with correct capitalisation, so that the partner reads a tidy sentence without extra work from me.

#### Acceptance Criteria

1. THE Composer SHALL hold a Composer_State containing the Message, the Conversation_Log and the Tape_History, and SHALL start with an empty Message, an empty Conversation_Log and an empty Tape_History.
2. WHEN a `character` Keyer_Output arrives, THE Composer SHALL append the character to the Message.
3. THE Composer SHALL apply Sentence_Case to the Message after every change to the Message.
4. WHEN a `character` Keyer_Output arrives and the Message is empty, THE Composer SHALL append the character in upper case.
5. WHEN a `character` Keyer_Output arrives and the Message ends with ". ", "? " or "! ", THE Composer SHALL append the character in upper case.
6. WHEN a `character` Keyer_Output arrives and none of criteria 4, 5 and 9 applies, THE Composer SHALL append the character in lower case.
7. WHEN an `element` Keyer_Output arrives, THE Composer SHALL add an inked element entry to the Tape_History without changing the Message.
8. WHEN a `character` Keyer_Output arrives, THE Composer SHALL add a committed letter entry to the Tape_History.
9. THE Composer SHALL write every Pronoun_I in the Message as "I", wherever it appears in a sentence, so that "i am", "yes i'm here", "i'll", "i've" and "i'd" become "I am", "Yes I'm here", "I'll", "I've" and "I'd".
10. WHEN a character that is a letter or a digit is appended directly after an "i" that was a Pronoun_I, THE Composer SHALL write that "i" in lower case unless it starts the Message or a sentence, so that "Ok I" followed by "t" becomes "Ok it".
11. THE Composer SHALL write a letter "i" that is not a Pronoun_I and does not start the Message or a sentence in lower case, so that "hi", "this is it", "pi" and "ill" keep a lower-case "i".

### Requirement 2: Spaces

**User Story:** As an operator, I want spaces added by a pause or by a command, so that I can separate words without extra presses.

#### Acceptance Criteria

1. WHEN a `space` Keyer_Output arrives or the Command_Code `cmd:space` arrives, THE Composer SHALL append one space to the Message.
2. IF the Message is empty when a space is requested, THEN THE Composer SHALL leave the Message unchanged.
3. IF the Message already ends with a space when a space is requested, THEN THE Composer SHALL leave the Message unchanged.
4. THE Composer SHALL keep the Message free of a leading space and free of two consecutive spaces after every change.

### Requirement 3: Delete commands

**User Story:** As an operator, I want to remove a wrong letter or word, so that I can correct mistakes with the same switch.

#### Acceptance Criteria

1. WHEN the Command_Code `cmd:delete-char` arrives or the Delete menu item is chosen, THE Composer SHALL remove the last character of the Message.
2. WHEN the Command_Code `cmd:delete-word` arrives, THE Composer SHALL remove the last word of the Message together with any spaces that follow the last word.
3. IF the Message is empty when a delete is requested, THEN THE Composer SHALL leave the Message unchanged.
4. WHEN a character is appended and the last character is then deleted, THE Composer SHALL return the Message to its value before the character was appended.
5. WHEN a delete leaves the Message ending in a character that changes the Sentence_Case of later letters, THE Composer SHALL re-apply Sentence_Case to the Message.

### Requirement 4: Speak and the conversation log

**User Story:** As an operator, I want to speak my message and see it in a log, so that the partner hears it and can read what was said.

#### Acceptance Criteria

1. WHEN the Command_Code `cmd:speak` arrives or the Speak menu item is chosen and the trimmed Message is not empty, THE Composer SHALL append an entry to the Conversation_Log containing the trimmed Message and the timestamp of the request.
2. WHEN the Composer appends a Conversation_Log entry, THE Composer SHALL clear the Message and SHALL report a `spoken` event carrying the trimmed text.
3. IF the trimmed Message is empty when speak is requested, THEN THE Composer SHALL leave the Composer_State unchanged and SHALL report a `nothing-to-say` event.
4. THE Composer SHALL preserve the Conversation_Log entries in the order in which they were spoken.
5. WHEN the Clear message menu item is confirmed, THE Composer SHALL clear the Message and SHALL leave the Conversation_Log unchanged.

### Requirement 5: Alarm request and rejected sequences

**User Story:** As an operator, I want SOS to call for help and wrong sequences to be recorded clearly, so that a carer can be called and mistakes are visible.

#### Acceptance Criteria

1. WHEN the Command_Code `cmd:alarm` arrives, THE Composer SHALL report an `alarm-requested` event and SHALL leave the Message unchanged.
2. THE Compose_Controller SHALL expose the `alarm-requested` event to subscribers so that a later spec can raise the alarm.
3. WHEN a `rejected` Keyer_Output arrives, THE Composer SHALL leave the Message unchanged and SHALL add a struck-through entry carrying the rejected sequence to the Tape_History.
4. WHEN a `long-hold` Keyer_Output arrives, THE Composer SHALL leave the Message unchanged.

### Requirement 6: Composer reducer properties

**User Story:** As a maintainer, I want the Composer proved with property-based tests, so that the operator's words are never corrupted.

#### Acceptance Criteria

1. THE Composer SHALL be a pure function of the previous Composer_State and one input, with no clock, no randomness and no imports outside `src/engine` and `src/compose`.
2. FOR ALL sequences of Keyer_Outputs and commands, THE Composer SHALL never throw and SHALL return a valid Composer_State.
3. FOR ALL sequences of Keyer_Outputs and commands, THE Composer SHALL keep the Message free of a leading space and free of two consecutive spaces.
4. FOR ALL sequences of Keyer_Outputs and commands, THE Composer SHALL keep the Message in Sentence_Case.
5. FOR ALL Messages and characters, appending a character and then deleting the last character SHALL return the original Message.
6. FOR ALL non-empty trimmed Messages, speaking SHALL move the trimmed Message to the end of the Conversation_Log unchanged and SHALL leave an empty Message.
7. FOR ALL Composer_States with an empty trimmed Message, speaking SHALL leave the Composer_State unchanged.
8. FOR ALL sequences of inputs, THE Composer SHALL leave the Conversation_Log entries in their original order and SHALL change the Conversation_Log only by appending.
9. FOR ALL Messages, Sentence_Case SHALL write every Pronoun_I as "I" and SHALL give every other letter the case set by the sentence-start rule.
10. FOR ALL Messages, applying Sentence_Case twice SHALL give the same result as applying it once, and the result SHALL depend only on the lower-case form of the Message.
11. FOR ALL Messages `p` that are empty or end with a Word_Boundary character, and FOR ALL strings `s`, Sentence_Case of `p + s` SHALL start with Sentence_Case of `p`.

### Requirement 7: Speech output

**User Story:** As an operator, I want my message spoken aloud, so that the partner hears me without looking at the screen.

#### Acceptance Criteria

1. THE Speaker SHALL expose `speak(text)`, `cancel()`, `isAvailable()` and `voices`.
2. WHEN `speak(text)` is called, THE Speaker SHALL call `cancel()` on `speechSynthesis` before queuing the utterance.
3. WHEN `speak(text)` is called with text longer than 160 characters, THE Speaker SHALL split the text at sentence or word boundaries into utterances of at most 160 characters and SHALL speak them in order, so that Chrome does not stop a long utterance.
4. WHEN the browser reports voices after the first load through the `voiceschanged` event, THE Speaker SHALL update `voices` with the new list.
5. WHERE the Compose_Settings_Store holds a voice that is present in `voices`, THE Speaker SHALL use that voice for the utterance.
6. IF `speechSynthesis` is missing or `voices` stays empty, THEN THE Speaker SHALL report `isAvailable()` as false.
7. IF `isAvailable()` is false when the Message is spoken, THEN THE Compose_Screen SHALL show the spoken message in large type together with a one-line explanation that this device cannot speak aloud.
8. THE Speaker SHALL accept an injected `speechSynthesis` object so that tests can substitute a Fake_Speaker.

### Requirement 8: Sound and cues

**User Story:** As an operator, I want to hear each press and each result, so that I know the app has received my switch.

#### Acceptance Criteria

1. WHEN the first switch press of the session arrives, THE Sound_Service SHALL create the `AudioContext` or resume it when it is suspended.
2. WHILE the Sound_Mode is `tone` and the switch is down, THE Sound_Service SHALL play a sine tone at 620 Hz with a 5 ms attack and a 5 ms release.
3. WHILE the Sound_Mode is `sounder`, THE Sound_Service SHALL play a short synthesised click on switch down and a lower synthesised clack on switch up.
4. WHILE the Sound_Mode is `off`, THE Sound_Service SHALL produce no switch sound and no Cue sound.
5. WHEN a letter is committed, a sequence is rejected, the Action_Menu opens or an Action_Menu item is chosen, THE Sound_Service SHALL play the Cue assigned to that event, and the four Cues SHALL differ from one another in pitch pattern.
6. WHEN a Cue sounds, THE Compose_Screen SHALL show the matching visual cue and a text equivalent in a Live_Region.
7. IF `AudioContext` is unavailable, THEN THE Sound_Service SHALL continue without sound and THE Compose_Screen SHALL keep every visual cue.
8. THE Sound_Service SHALL accept an injected audio context factory so that tests can substitute a fake.

### Requirement 9: Switch wiring to the Keyer

**User Story:** As an operator, I want every press from my switch keyed with timing that fits me, so that I can write at my own pace.

#### Acceptance Criteria

1. WHEN the Compose_Screen is shown, THE Compose_Controller SHALL start the Switch_Hub and SHALL stop the Switch_Hub when the Compose_Screen is left.
2. THE Compose_Controller SHALL hold one TimingConfig and one adaptive state for each switch source, with the TimingConfig initialised from `defaultTimingConfig(source)`.
3. WHILE the Action_Menu is closed, WHEN a Switch_Hub event arrives, THE Compose_Controller SHALL pass the event to `keyerReduce` with the TimingConfig and adaptive state of the event's source and SHALL apply the returned outputs to the Composer.
4. WHEN `keyerReduce` returns an updated adaptive state, THE Compose_Controller SHALL store the updated adaptive state for that source.
5. WHILE the Keyer has a non-empty sequence or an armed word space, THE Compose_Controller SHALL schedule a Keyer tick event on each animation frame through the injected Scheduler.
6. WHILE the Keyer has an empty sequence and no armed word space and the switch is up, THE Compose_Controller SHALL not schedule any animation frame.
7. THE Compose_Controller SHALL take every timestamp from the injected Clock and SHALL not call `Date.now()`, `performance.now()` or `setTimeout`.
8. WHEN a Switch_Hub event arrives, THE Compose_Controller SHALL start the visual feedback and the sound for that event within the same animation frame and SHALL defer heavy work such as speech to after that feedback.
9. WHEN the Keyer emits a `long-hold` output while the Action_Menu is closed, THE Compose_Controller SHALL open the Action_Menu.
10. WHEN the Keyer emits a `command` output, THE Compose_Controller SHALL apply the command through the Composer or report the alarm request as defined in Requirement 5.
11. WHEN the Keyer emits a `character` output, THE Compose_Controller SHALL announce the character through a Live_Region.
12. WHEN the Composer reports a `spoken` event, THE Compose_Controller SHALL call `speak` on the Speaker with the spoken text.

### Requirement 10: Menu control by the switch

**User Story:** As an operator, I want the same switch to move through the menu, so that I never need another input.

#### Acceptance Criteria

1. WHILE the Action_Menu is open, THE Compose_Controller SHALL pass each completed press to the engine classifier with the Effective_Timing of the press's source and SHALL send the result to the Scan reducer instead of the Keyer.
2. WHILE the Action_Menu is open, WHEN a press is classified as a dot, THE Compose_Controller SHALL send a `next` event to the Scan reducer.
3. WHILE the Action_Menu is open, WHEN a press is classified as a dash, THE Compose_Controller SHALL send a `choose` event to the Scan reducer.
4. WHILE the Action_Menu is open, WHEN a press is classified as a long hold, THE Compose_Controller SHALL send a `back` event to the Scan reducer and SHALL close the Action_Menu.
5. WHILE the Action_Menu is open, WHEN a press is classified as ignored, THE Compose_Controller SHALL leave the highlighted item unchanged.
6. WHEN the Action_Menu opens, THE Compose_Controller SHALL discard the Keyer sequence that was pending and SHALL ignore the "up" event that ends the opening long hold.
7. WHEN the Action_Menu closes, THE Compose_Controller SHALL return control to the Keyer with an initial Keyer state, and SHALL ignore the "up" event that ends the closing long hold.
8. WHEN a menu item is chosen and the item has no Confirmation_Step, THE Compose_Controller SHALL run the item's action, close the Action_Menu and play the "item chosen" Cue.

### Requirement 11: Persisted compose settings

**User Story:** As a helper, I want sound, voice, text size and keying mode remembered, so that setup is done once.

#### Acceptance Criteria

1. THE Compose_Settings_Store SHALL hold Sound_Mode, voice name, text size and keying mode, with the defaults `tone`, no voice chosen (browser default), 100 percent and `one-switch`.
2. THE Compose_Settings_Store SHALL persist its values to localStorage under keys that start with `sounder:v1:`.
3. THE Compose_Settings_Store SHALL carry a version number and a migration function so that a later change of shape can migrate stored values.
4. IF stored values are missing, malformed or outside the allowed set, THEN THE Compose_Settings_Store SHALL use the default for each affected field.
5. WHEN the keying mode setting is `two-switch`, THE Compose_Controller SHALL configure the Keyer for two-switch mode with the `dot` switch id as the dot switch.
6. THE Compose_Settings_Store SHALL import no code from `src/ui` and SHALL expose a Settings interface that later specs can use.

### Requirement 12: Welcome to Compose

**User Story:** As an operator, I want the first press to open the Compose screen, so that I can begin without finding a button.

#### Acceptance Criteria

1. WHEN the first switch press of any switch source arrives on the Welcome screen, THE App SHALL show the Compose_Screen.
2. WHEN the App shows the Compose_Screen because of that first press, THE Compose_Controller SHALL discard that press so that the Keyer does not receive it.
3. WHEN the switch is still down at the moment the Compose_Screen appears, THE Compose_Controller SHALL ignore the matching "up" event.
4. THE App SHALL keep a single `screen` value and SHALL not use a URL router.

### Requirement 13: Brass key

**User Story:** As an operator using a touch screen, I want a large key that moves when I press it, so that I can see and feel that my press registered.

#### Acceptance Criteria

1. THE Brass_Key SHALL fill at least one third of the viewport height at a 360 by 640 pixel viewport.
2. WHEN the switch goes down, THE Brass_Key SHALL show a depressed state within one animation frame.
3. WHEN the switch goes up, THE Brass_Key SHALL return to its raised state within one animation frame.
4. THE Brass_Key SHALL carry the pointer switch target attributes from `switchTargetProps()`.
5. THE Brass_Key SHALL show the Active_Source as a text label.
6. WHILE the viewport is wider than 768 pixels, THE Brass_Key SHALL stay at least 200 pixels high and at least 50 percent of the viewport width.
7. THE Brass_Key SHALL show a text label that names its purpose, and SHALL not rely on an icon alone.

### Requirement 14: Hold meter and letter pause ring

**User Story:** As a beginner, I want to see how long to hold and how long I have before a letter is committed, so that I learn my own rhythm.

#### Acceptance Criteria

1. WHILE the switch is down, THE Hold_Meter SHALL fill in proportion to the time the switch has been held.
2. THE Hold_Meter SHALL mark three labelled zones: dot, dash and menu.
3. THE Hold_Meter SHALL place the zone boundaries from the Effective_Timing of the Active_Source, so that the boundary between dot and dash sits at the effective dot/dash threshold and the boundary between dash and menu sits at the effective long-hold threshold.
4. WHEN the adaptive state for the Active_Source changes, THE Hold_Meter SHALL move the zone boundaries to match the new Effective_Timing.
5. WHILE the switch is down, THE Hold_Meter SHALL show the name of the current zone as text.
6. WHILE the Keyer has a non-empty sequence and the switch is up, THE Letter_Pause_Ring SHALL drain from full to empty over the effective letter pause, measured from the last "up" timestamp.
7. WHEN the Keyer commits the sequence, THE Letter_Pause_Ring SHALL reset to hidden.
8. WHILE Reduced_Motion is on, THE Hold_Meter SHALL fill in discrete zones and the Letter_Pause_Ring SHALL change in discrete steps.

### Requirement 15: Paper tape

**User Story:** As an operator, I want a strip that records what I just keyed, so that I can see my sequence and any mistake.

#### Acceptance Criteria

1. WHEN an `element` Keyer_Output arrives, THE Tape SHALL ink a round dot for a dot and a bar for a dash.
2. WHEN a letter is committed, THE Tape SHALL print the decoded letter in upper case beneath the elements of that letter.
3. WHEN a `rejected` Keyer_Output arrives, THE Tape SHALL show the rejected elements struck through.
4. THE Tape SHALL show only entries from the last 8 seconds, measured against the injected Clock.
5. WHILE Reduced_Motion is off, THE Tape SHALL advance with a transition shorter than 150 ms.
6. WHILE Reduced_Motion is on, THE Tape SHALL advance in discrete steps without a glide.
7. THE Tape SHALL give a text equivalent for each inked element, printed letter and rejected sequence to assistive technology, through a Live_Region for letters and rejected sequences.

### Requirement 16: Morse tree

**User Story:** As a beginner, I want a tree that shows where each press leads, so that I can write before I know the code.

#### Acceptance Criteria

1. THE Morse_Tree SHALL render as SVG with the root at the top, a dot branch to the left and a dash branch to the right.
2. THE Morse_Tree SHALL show the letters of the first four levels at their nodes at all times.
3. WHILE the Keyer sequence has one to four elements, THE Morse_Tree SHALL draw the path from the root to the node of the sequence thicker and in `--signal`.
4. WHILE the Keyer sequence is a prefix of a table entry, THE Morse_Tree SHALL emphasise the two possible next nodes.
5. WHEN the Keyer sequence has more than four elements, THE Morse_Tree SHALL show the next level, with digits and punctuation, for the current branch only.
6. FOR ALL codes in the engine code table with letters, digits and punctuation, THE Morse_Tree SHALL light exactly the nodes along that code's path when the sequence equals that code.
7. IF the Keyer sequence is not a prefix of any table entry, THEN THE Morse_Tree SHALL show the path as unmatched in a way that does not rely on colour alone.
8. THE Morse_Tree SHALL stay legible at a viewport width of 360 pixels, with node labels of at least 12 pixels rendered size.
9. THE Morse_Tree SHALL give an accessible name and a text description of the current path and next letters.
10. WHERE the active Morse_Tree view is the lit path, THE Morse_Tree SHALL use thickness in addition to colour to mark the path.

### Requirement 17: Message, log and layout

**User Story:** As a partner, I want to read the message and the log from across the room, so that I can follow the conversation.

#### Acceptance Criteria

1. THE Compose_Screen SHALL fit a 360 by 640 pixel viewport with no scrolling, with the log at the top, then the message, the Morse_Tree, the Tape, the suggestion strip and the Brass_Key at the bottom.
2. WHILE the viewport is wider than 768 pixels, THE Compose_Screen SHALL place the Morse_Tree and the Conversation_Log side by side.
3. THE Compose_Screen SHALL render the Message and the Conversation_Log in `--paper` on `--ink` with a contrast ratio of at least 7:1.
4. THE Compose_Screen SHALL render the Message at no less than 28 px on a phone viewport and no less than 40 px on a desktop viewport, scaled by the text size setting.
5. THE Compose_Screen SHALL show the Conversation_Log text without truncation and SHALL show the most recent entries when the entries do not all fit.
6. WHILE the Message is empty, THE Compose_Screen SHALL show a prompt that teaches the first letter, reading "Tap the key for E".
7. WHILE the Conversation_Log is empty, THE Compose_Screen SHALL show a line that explains the log fills as messages are spoken.
8. THE Compose_Screen SHALL show an empty suggestion strip region reserved for a later spec.
9. THE Compose_Screen SHALL use colour tokens from `src/ui/theme.css` and no literal colour values in components.
10. THE Compose_Screen SHALL not show ghosts, pumpkins, cobwebs or dripping type.
11. WHEN `isAvailable()` of the Speaker is false, THE Compose_Screen SHALL show the explanation defined in Requirement 7 in a visible, persistent line.

### Requirement 18: Action menu

**User Story:** As an operator, I want a menu I can scan with the same switch, so that I can speak, delete and clear without any other input.

#### Acceptance Criteria

1. WHEN a long hold occurs while the Action_Menu is closed, THE Compose_Screen SHALL show the Action_Menu with the first item highlighted.
2. THE Action_Menu SHALL list the items Space, Delete, Speak, Clear message and Close in that order.
3. THE Action_Menu SHALL build its items from the Menu_Item_Registry, where each item has an identifier, a label, an optional Command_Code hint, an action and an order position.
4. WHERE a registry item is added by a later spec, THE Action_Menu SHALL show the item in its order position without a change to the Action_Menu component.
5. THE Action_Menu SHALL show exactly one highlighted item at a time with a 4 px `--brass` border, a scale-up of the item and a pointer mark.
6. THE Action_Menu SHALL render item labels at no less than 28 px so that the labels are readable from two metres.
7. WHERE an item has a Command_Code, THE Action_Menu SHALL show the code as a hint using dot and bar shapes together with a text equivalent.
8. WHEN the highlight moves past the last item, THE Action_Menu SHALL wrap to the first item.
9. WHEN the Close item is chosen, THE Action_Menu SHALL close.
10. WHEN the Clear message item is chosen, THE Action_Menu SHALL show a Confirmation_Step with the items Clear and Cancel, where Cancel is highlighted first.
11. WHEN Cancel is chosen or a long hold occurs during the Confirmation_Step, THE Action_Menu SHALL return to the main list without clearing the Message.
12. WHEN Clear is chosen in the Confirmation_Step, THE Composer SHALL clear the Message and THE Action_Menu SHALL close.
13. THE Action_Menu SHALL remain open until the operator closes or completes it, with no timer that closes it.
14. THE Action_Menu SHALL announce the highlighted item label through a Live_Region each time the highlight moves.
15. THE Action_Menu SHALL not require the pointer or the keyboard beyond the switch key.

### Requirement 19: Accessibility and motion

**User Story:** As an operator or partner who relies on assistive technology or reduced motion, I want the screen to be announced and calm, so that I can follow it without strain.

#### Acceptance Criteria

1. WHEN a letter is committed, THE Compose_Screen SHALL announce the letter through a polite Live_Region.
2. WHEN a message is spoken, THE Compose_Screen SHALL announce the spoken message through a polite Live_Region.
3. WHEN the Action_Menu opens, closes or changes its highlighted item, THE Compose_Screen SHALL announce the change through a polite Live_Region.
4. WHILE Reduced_Motion is on, THE Compose_Screen SHALL show no pulsing, no glow and no gliding motion.
5. THE Compose_Screen SHALL use no animation or visual state that changes more than three times in any one second.
6. THE Compose_Screen SHALL meet WCAG 2.2 AA, and the Compose_Screen with the Action_Menu closed and with the Action_Menu open SHALL produce no violations in an `@axe-core/playwright` scan.
7. THE Compose_Screen SHALL use semantic HTML elements and a visible, non-colour-only focus or highlight indicator on every item reached by scanning.
8. WHEN "nothing to say" is reported, THE Compose_Screen SHALL show the text "Nothing to say" in a Live_Region and keep the text visible until the next switch press.

### Requirement 20: Layering and engine use

**User Story:** As a maintainer, I want the dependency rules kept, so that the engine stays pure and the logic stays testable.

#### Acceptance Criteria

1. THE Composer SHALL import only from `src/engine` and `src/compose`, and SHALL contain no React import.
2. THE Speaker and the Sound_Service SHALL live in `src/speech` and SHALL be used by other code through their interfaces.
3. THE Compose_Settings_Store SHALL live in `src/state` and SHALL be used by other code through its interface.
4. THE Compose_Screen SHALL contain no Morse decoding and no timing logic, and SHALL read decoded and timing values from the Compose_Controller and the engine.
5. THE implementation SHALL leave the behaviour and the public API of `src/engine` and `src/input` unchanged.
6. THE implementation SHALL use Named exports and SHALL add no runtime dependency beyond those in `tech.md` without a one-line justification in design.md.
7. THE implementation SHALL make no network request at runtime.

### Requirement 21: Tests

**User Story:** As a maintainer, I want automated tests that drive the screen with the switch alone, so that a regression of the one-switch rule fails the build.

#### Acceptance Criteria

1. THE test suite SHALL include fast-check properties for the Composer in `src/compose/*.property.test.ts` covering the invariants in Requirement 6.
2. THE test suite SHALL include a component test that, for every code in the engine code table, renders the Morse_Tree with that sequence and checks that the lit path matches the sequence.
3. THE test suite SHALL include a component test of the Action_Menu that checks order, wrap-around, the single highlight, the Confirmation_Step and the registry extension.
4. THE test suite SHALL include a Controller test that checks that Keyer ticks are scheduled only while a sequence or an armed word space is pending.
5. THE test suite SHALL include Playwright tests in `tests/e2e/` that use only Space keydown and keyup events, a Fake_Clock and a fake `speechSynthesis` installed by an init script.
6. WHEN the Playwright test keys "HI" with ideal timing and waits for the letters, THE Compose_Screen SHALL show the Message "Hi".
7. WHEN the Playwright test opens the Action_Menu with a long hold and chooses Speak, THE Compose_Screen SHALL show "Hi" in the Conversation_Log and the fake `speechSynthesis` SHALL have received "Hi".
8. WHEN the Playwright test keys a letter followed by the delete code `.-.-`, THE Compose_Screen SHALL show the Message as it was before the letter.
9. WHEN the Playwright test opens the Action_Menu, scans it with taps and closes it with a long hold, THE Compose_Screen SHALL show the menu open, the highlight moving and the menu closed.
10. THE Playwright test suite SHALL run `@axe-core/playwright` on the Compose_Screen and SHALL find no violations.
11. THE implementation SHALL not weaken or delete an existing test or property to make a task pass.
12. WHEN the work is complete, THE project SHALL pass `npm run check` and `npm run test:e2e`.

### Requirement 22: Task records

**User Story:** As a reviewer, I want a record of what each task changed, so that I can follow the build.

#### Acceptance Criteria

1. WHEN a task in tasks.md is finished, THE implementer SHALL mark the task as done in tasks.md.
2. WHEN a task is finished, THE implementer SHALL append one line to `docs/build-log.md` with the date, what changed and anything surprising, including any property counter-example found.
3. IF a property test fails, THEN THE implementer SHALL keep the shrunk counter-example as a regression test and SHALL fix the code instead of weakening the property.
4. THE implementer SHALL not create a git commit.
