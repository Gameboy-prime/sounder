# Requirements Document

## Introduction

The Compose screen works end to end: keying, the lit tree path, the tape, the action menu and speech. It does not yet look finished. This feature is a visual and layout pass on Compose and a small addition to Welcome, following `.kiro/steering/design-language.md` ("a telegraph office at night: one lamp, a brass key, a strip of paper tape").

The operator reviewed the screen at 390x780 and 1280x800 and found these problems: an empty band at the top of the phone layout, an invisible screen title, a cramped fourth tree row with dark placeholder dots and a clipped digit level, a tape that clips its marks, a heavy hold meter, a monospace status line, a plain key, a menu that hides the key, and a desktop layout with a floating tree and small message and key.

Scope:

- In scope: the markup and CSS of the Compose screen components in `src/ui/compose`, the Welcome screen in `src/ui/shared/WelcomeScreen.tsx`, design tokens in `src/ui/theme.css`, the tests that cover changed markup, new tests, and screenshots.
- Out of scope: any change to keying, timing, classification, composer, speech, menu contents, or scan behaviour. Every existing behaviour, test and accessibility property stays working. The write-guard hook (Part A) is specified separately.

Design targets: phones at 360x640 and 390x844 first, then 1024 to 1440 px wide desktop. Every requirement applies in all three themes (Telegraph, High contrast, Paper) unless it names one.

Switch path: this feature adds no input. The header chips, legend, log, tape and status text are information only and are not scan targets. The key remains the only switch target while the menu is closed, and the menu list is the only scan target while the menu is open. The one-switch rule is unchanged.

## Glossary

- **Compose_Screen**: the React screen in `src/ui/compose/ComposeScreen.tsx` that renders the header, log, message line, tree, tape, suggestions, status text, hold meter row, key and action menu.
- **Welcome_Screen**: the React screen in `src/ui/shared/WelcomeScreen.tsx`.
- **Header**: the slim top band of the Compose_Screen holding the wordmark and the status chips.
- **Wordmark**: the word "Sounder" set in Fraunces.
- **Status_Chip**: a small read-only pill in the Header showing one fact, either the active switch source or the current speed in words per minute.
- **Speed**: the current words per minute, equal to 1200 divided by `effectiveTiming(...).unitMs`, rounded to the nearest whole number.
- **Conversation_Log**: the section of spoken messages, newest at the bottom, nearest the Message_Line.
- **Message_Line**: the large-type display of the message being composed.
- **Caret**: the brass bar at the end of the message text.
- **Morse_Tree**: the SVG binary tree in `src/ui/compose/MorseTree.tsx`.
- **Node**: one circle in the Morse_Tree that represents a path of elements.
- **Slot**: a position in the four-level base tree where a Node could be drawn. A Slot is unused when no code in the engine table passes through it.
- **Base_Levels**: the first four levels of the Morse_Tree, which hold the letters.
- **Deep_Level**: a level below the Base_Levels, holding digits and punctuation, drawn only when the keyed path reaches it.
- **Tree_Layout**: the pure function that maps the available width and the sequence to Node positions, Node radii and bounds.
- **Tape**: the paper strip in `src/ui/compose/Tape.tsx`.
- **Print_Head**: the fixed marker on the Tape at about 70 percent of its width, where the newest mark sits.
- **Hold_Meter**: the slim track that fills while the switch is down, with three zones: dot, dash, menu.
- **Pause_Ring**: the draining ring from `LetterPauseRing.tsx` that shows the letter pause.
- **Meter_Row**: the single row holding the Hold_Meter and the Pause_Ring.
- **Status_Text**: the one-line text in `StatusLine.tsx` that announces the last result and the current press zone.
- **Brass_Key**: the on-screen key in `BrassKey.tsx`.
- **Knob**: the round dark shape at the centre of the Brass_Key plate.
- **Suggestion_Strip**: the row of up to three suggestion pills.
- **Action_Menu**: the scannable menu opened by a long hold, in `ActionMenu.tsx`.
- **Scrim**: the translucent layer behind the Action_Menu.
- **Content_Column**: the single vertical column of the phone layout, with 16 px side gutters.
- **Spacing_Scale**: the set of spacing values that are multiples of 8 px, with 4 px permitted only for hairline offsets inside a component.
- **Reduced_Motion**: the state where `prefers-reduced-motion` is set or the in-app reduced motion setting is on.
- **Design_Tokens**: the colour and font tokens declared in `src/ui/theme.css`: `--ink`, `--ink-raised`, `--rule`, `--paper`, `--paper-ink`, `--muted`, `--brass`, `--signal`, `--alarm`.
- **Phone_Viewport**: a viewport 360 to 767 px wide.
- **Desktop_Viewport**: a viewport 1024 to 1440 px wide.
- **Review_Viewports**: 360x640, 390x844 and 1280x800.
- **Screenshot_Set**: the PNG files saved to `docs/screenshots/` by Requirement 15.

## Requirements

### Requirement 1: Slim header with status chips

**User Story:** As a partner, I want a clear title and a quiet status line at the top of the screen, so that I know which app and input I am looking at without the top of the phone sitting empty.

#### Acceptance Criteria

1. THE Compose_Screen SHALL render a Header no taller than 56 px at the top of the Content_Column on a Phone_Viewport.
2. THE Header SHALL show the Wordmark at the left, set in Fraunces at a size of at least 20 px, in `--paper`.
3. THE Header SHALL show two Status_Chips at the right: one naming the active switch source and one showing the Speed with the unit "wpm".
4. WHEN the active switch source changes, THE Header SHALL update the source Status_Chip in the same render.
5. WHEN the effective timing changes, THE Header SHALL update the Speed Status_Chip in the same render.
6. WHILE no switch source has been used, THE Header SHALL show the text "Key" or the configured default source name in the source Status_Chip, never an empty chip.
7. THE Header SHALL contain no button, link or other pointer-activated control.
8. THE Header SHALL expose each Status_Chip text to screen readers as plain text, with a label that states what the chip means (for example "Input: Keyboard" and "Speed: 5 words per minute").
9. THE Compose_Screen SHALL keep a visible or screen-reader-only level-one heading named "Compose" so that the existing heading and landmark structure is unchanged.
10. THE Header SHALL render the Status_Chips in `--muted` text on `--ink` with a contrast ratio of at least 4.5:1, and with a `--rule` outline.

### Requirement 2: Conversation log as a short conversation

**User Story:** As a partner, I want to read the last few things the operator said as a conversation, so that I can follow the exchange from across the room.

#### Acceptance Criteria

1. THE Conversation_Log SHALL show at most the three most recent spoken messages, oldest at the top and newest at the bottom, adjacent to the Message_Line.
2. THE Conversation_Log SHALL render the newest entry in `--paper` at a size of at least 24 px on a Phone_Viewport and at least 32 px on a Desktop_Viewport.
3. THE Conversation_Log SHALL render each older entry at a smaller size than the entry below it and in `--muted`.
4. THE Conversation_Log SHALL keep every entry's text contrast against `--ink` at 7:1 or higher in the Telegraph and High contrast themes, using size and colour step rather than opacity to make older entries recede.
5. THE Conversation_Log SHALL show a small time beside each entry, formatted from the entry's `timestamp` as hours and minutes.
6. THE Conversation_Log SHALL wrap long entries and SHALL show each entry in full without truncation.
7. WHEN the log has no entries, THE Conversation_Log SHALL show the text "Messages you speak appear here."
8. WHILE speech is unavailable, THE Conversation_Log SHALL keep showing the existing explanatory note and the latest entry in large type.
9. WHEN a message is spoken, THE Conversation_Log SHALL add the entry as the newest line without moving the Message_Line or any element below it.
10. THE Conversation_Log SHALL keep the accessible name "Conversation log" and the existing test identifiers.

### Requirement 3: Message line

**User Story:** As a partner, I want the message in large, clear type that always shows the latest words, so that I can read it from two metres.

#### Acceptance Criteria

1. THE Message_Line SHALL set message text in Atkinson Hyperlegible at a size of at least 34 px on a Phone_Viewport and at least 48 px on a Desktop_Viewport, multiplied by the text scale setting.
2. THE Message_Line SHALL render message text in `--paper` on `--ink` or `--ink-raised` with a contrast ratio of at least 7:1 in the Telegraph and High contrast themes.
3. THE Message_Line SHALL show a Caret in `--brass` after the last character of the message.
4. WHILE Reduced_Motion is off, THE Caret SHALL blink no faster than once every 1.2 seconds, which is at most one blink per second.
5. WHILE Reduced_Motion is on, THE Caret SHALL stay steady and visible.
6. WHEN the message is longer than one line, THE Message_Line SHALL wrap the text onto further lines.
7. WHEN the wrapped message is taller than the Message_Line area, THE Message_Line SHALL keep the most recent text and the Caret visible, hiding the oldest lines, without scrolling the page.
8. WHEN the message is empty, THE Message_Line SHALL show the existing prompt in `--muted`, with the Caret.
9. THE Message_Line SHALL keep its existing live-region behaviour, so that screen readers continue to announce the message.

### Requirement 4: Morse tree layout from available width

**User Story:** As an operator, I want a tree whose letters never overlap or clip, so that I can always see where the next press leads.

#### Acceptance Criteria

1. THE Tree_Layout SHALL compute Node positions and radii from the tree's available width, and SHALL be a pure function with no DOM access.
2. THE Tree_Layout SHALL place no two Node circles so that they overlap, for every available width from 320 to 1440 px and every sequence the keyer can produce.
3. THE Tree_Layout SHALL place every Node, including its outline stroke, inside the tree's bounds, for every available width from 320 to 1440 px and every sequence the keyer can produce.
4. THE Tree_Layout SHALL reduce Node radius by level, so that at an available width of 390 px the levels one to four use radii of about 17, 15, 13 and 11 px.
5. THE Morse_Tree SHALL scale each letter's font size with its Node radius, and SHALL keep letters at least 10 px tall on a 360 px wide Phone_Viewport.
6. THE Morse_Tree SHALL draw no Node for a Slot that is unused.
7. WHERE a Slot is unused, THE Morse_Tree SHALL draw either nothing or a short faint tick in `--rule`, and SHALL NOT draw a filled dot.
8. THE Morse_Tree SHALL draw each dot branch (leftward) as a short dotted line and each dash branch (rightward) as a dashed line, both in `--rule` when not lit.
9. THE Morse_Tree SHALL show a legend under the root reading "dot ←  → dash" in IBM Plex Mono, with the arrows pointing toward the branch each word names.
10. THE Morse_Tree SHALL render all four Base_Levels in full at every available width in Requirement 4.2, including the fourth row.
11. THE Morse_Tree SHALL keep its existing `data-testid`, `data-path`, `data-lit` and `data-next` attributes and its accessible description.

### Requirement 5: Morse tree lit path and next letters

**User Story:** As an operator, I want the path I have keyed and my next choices to stand out, so that I always know what my next press will do.

#### Acceptance Criteria

1. THE Morse_Tree SHALL draw each lit edge in `--signal` at a stroke width at least twice that of an unlit edge.
2. WHILE Reduced_Motion is off, THE Morse_Tree SHALL draw a soft glow around the lit path.
3. WHILE Reduced_Motion is on, THE Morse_Tree SHALL draw the lit path without a glow.
4. THE Morse_Tree SHALL fill the current Node with `--signal` and draw its letter in `--ink`.
5. THE Morse_Tree SHALL draw a `--signal` outline on each of the two Nodes reachable with one more press.
6. WHILE the keyed sequence matches no code, THE Morse_Tree SHALL keep the dashed lit edge and the "not a letter" text, so that the state is not shown by colour alone.
7. THE Morse_Tree SHALL show each lit Node's state with a cue other than colour, namely the thicker edge and the filled Node.

### Requirement 6: Deep level stays inside the viewport

**User Story:** As an operator, I want digits and punctuation to appear without being cut off, so that I can see the whole path when my sequence goes past four elements.

#### Acceptance Criteria

1. WHEN the keyed sequence is longer than four elements, THE Morse_Tree SHALL draw each Deep_Level below the lit Node of the previous level.
2. WHEN the keyed sequence reaches the Deep_Level, THE Tree_Layout SHALL clamp every Deep_Level Node, with its outline, inside the tree's horizontal and vertical bounds.
3. WHEN the keyed sequence is four elements or fewer, THE Morse_Tree SHALL draw no Deep_Level.
4. WHEN the keyed sequence is at most nine elements long (the longest command), THE Tree_Layout SHALL keep every drawn Node inside the tree's bounds and without overlap with any other Node.
5. WHEN the Deep_Level appears or disappears, THE Morse_Tree SHALL keep the same outer height, so that no element below it moves.

### Requirement 7: Paper tape

**User Story:** As an operator, I want the tape to look like a real strip with a clear present moment, so that I can see what I just keyed and what it became.

#### Acceptance Criteria

1. THE Tape SHALL render as a `--paper` strip about 72 px tall and as wide as the Content_Column, with a faint lengthwise guide line.
2. THE Tape SHALL draw each dot as a round mark and each dash as a short bar, in `--paper-ink`.
3. THE Tape SHALL print the decoded letter for each group beneath the group's marks in IBM Plex Mono, in `--paper-ink`.
4. WHEN a sequence is rejected, THE Tape SHALL draw the group's marks and text struck through in `--alarm`.
5. THE Tape SHALL draw a fixed Print_Head marker at about 70 percent of the Tape's width.
6. WHEN a mark is keyed, THE Tape SHALL place the newest mark at the Print_Head and move older marks to the left.
7. THE Tape SHALL fade out marks as they approach the left edge, so that no mark is cut off mid-shape.
8. THE Tape SHALL clip no mark and no letter at any edge other than through the left-edge fade.
9. WHEN the Tape has no entries, THE Tape SHALL show its empty-state text in `--paper-ink` muted to a contrast ratio of at least 4.5:1 against `--paper`.
10. WHILE Reduced_Motion is on, THE Tape SHALL advance in discrete steps without a glide.
11. THE Tape SHALL keep its existing test identifiers and the live announcement of decoded letters.

### Requirement 8: Hold meter row

**User Story:** As an operator, I want a slim meter that shows how long I have held and which zone I am in, so that I learn the length of a dash.

#### Acceptance Criteria

1. THE Hold_Meter SHALL render a single track 14 px tall and as wide as the Content_Column minus the Pause_Ring.
2. THE Hold_Meter SHALL divide the track into three zones, dot, dash and menu, with widths derived from `effectiveTiming` through `holdMeterBoundaries`.
3. THE Hold_Meter SHALL separate the zones with fine tick marks.
4. THE Hold_Meter SHALL print the zone names "dot", "dash" and "menu" in small caps beneath the track, each aligned under its zone.
5. WHILE the switch is down, THE Hold_Meter SHALL fill the track from the left in `--signal`, growing with the press duration.
6. WHILE the switch is down, THE Status_Text SHALL name the zone the press is in, as "Dot", "Dash" or "Menu".
7. WHILE Reduced_Motion is on, THE Hold_Meter SHALL fill in discrete zone steps instead of a continuous fill.
8. WHEN the effective timing changes, THE Hold_Meter SHALL redraw the zone widths from the new timing in the same render.
9. THE Compose_Screen SHALL place the Pause_Ring at the right end of the Meter_Row, with an accessible label stating that it shows the time left before the letter is committed.
10. THE Hold_Meter SHALL keep a zone readout available to screen readers.
11. IF a zone is narrower than its label, THEN THE Hold_Meter SHALL keep every zone name legible without overlap, by shortening only the visual label and keeping the full name as screen-reader text.

### Requirement 9: Calm status text

**User Story:** As an operator, I want one quiet line of text that tells me what just happened, so that the screen stays calm.

#### Acceptance Criteria

1. THE Status_Text SHALL render in Atkinson Hyperlegible at body size, in `--muted`, on one line.
2. THE Status_Text SHALL NOT use a monospace font.
3. THE Status_Text SHALL reserve one line of height at all times, so that layout does not move when the text appears or clears.
4. WHEN the text is longer than the available width, THE Status_Text SHALL shorten the visible text to fit one line and keep the full text in the live region.
5. THE Status_Text SHALL keep contrast of at least 4.5:1 against its background in every theme.
6. THE Status_Text SHALL keep its polite live-region announcement.

### Requirement 10: Brass key

**User Story:** As an operator, I want a large, solid key that visibly moves when I press it, so that I trust that every press registered.

#### Acceptance Criteria

1. THE Brass_Key SHALL render as a large rounded plate with a vertical gradient built from `--brass`, a thin lighter top edge and a darker bottom edge.
2. THE Brass_Key SHALL draw a round dark Knob at the centre of the plate, with a height of about 30 percent of the plate height and a faint highlight.
3. THE Brass_Key SHALL show one line of text beneath the Knob reading "Tap dot · Hold dash · Long hold menu", in `--ink` at body size.
4. THE Brass_Key SHALL show the active switch source as a small pill in the top-right corner of the plate.
5. WHILE the switch is down, THE Brass_Key SHALL move the plate and the Knob down by 3 px, darken the gradient slightly, remove the top highlight, and give the Knob an inner shadow.
6. WHEN the switch goes down or up, THE Brass_Key SHALL change to the matching state within one animation frame, using at most a 80 ms transition.
7. THE Brass_Key SHALL be at least one third of the viewport height on a Phone_Viewport.
8. THE Brass_Key SHALL be at least 280 px tall on a Desktop_Viewport.
9. THE Brass_Key SHALL use no wood grain, rivets, screws or other skeuomorphic decoration.
10. THE Brass_Key SHALL keep a text contrast of at least 4.5:1 for every piece of text on the plate, in every theme.
11. THE Brass_Key SHALL keep its focus indicator, its switch-target attributes, and its accessible name.
12. WHILE Reduced_Motion is on, THE Brass_Key SHALL change state without a transition.

### Requirement 11: Suggestion strip row

**User Story:** As an operator, I want the suggestion row to hold its place, so that the screen does not jump when suggestions arrive.

#### Acceptance Criteria

1. THE Suggestion_Strip SHALL reserve one row tall enough for pills of at least 40 px height, laid out for up to three pills across the Content_Column.
2. WHILE the Suggestion_Strip has no pills, THE Suggestion_Strip SHALL draw nothing visible and take no visual weight.
3. WHEN pills are added or removed, THE Compose_Screen SHALL keep every other element at the same position.
4. THE Suggestion_Strip SHALL NOT be a scan target in this feature, and SHALL NOT add any pointer-only control.

### Requirement 12: Spacing and the phone column

**User Story:** As an operator, I want an even, uncrowded layout, so that one thing at a time draws my eye.

#### Acceptance Criteria

1. THE Compose_Screen SHALL lay out all phone content in one Content_Column with 16 px left and right gutters.
2. THE Compose_Screen SHALL use only Spacing_Scale values for gaps between sections and for outer padding.
3. THE Compose_Screen SHALL keep every visible element at least 16 px from the left and right edges of the viewport, except full-bleed backgrounds and the Scrim.
4. THE Compose_Screen SHALL fit its content in the viewport height at 360x640 and 390x844 with no page scroll, at the default text scale.
5. THE Compose_Screen SHALL keep the same vertical order at all Phone_Viewport widths: Header, Conversation_Log, Message_Line, Suggestion_Strip, Morse_Tree, Tape, Meter_Row, Status_Text, Brass_Key.
6. THE Compose_Screen SHALL take its colours only from Design_Tokens, with no hard-coded colour value in any component or stylesheet other than `theme.css`.
7. WHERE the operator sets a text scale above 100 percent, THE Compose_Screen SHALL scale the Message_Line and Conversation_Log text and let the Conversation_Log shrink first, keeping the Message_Line, Brass_Key and Meter_Row fully visible.

### Requirement 13: Action menu scrim

**User Story:** As an operator, I want the rest of the screen to recede while the menu is open and the key to stay visible, so that I can see the key respond while I scan.

#### Acceptance Criteria

1. WHILE the Action_Menu is open, THE Compose_Screen SHALL draw a Scrim over the screen behind the Action_Menu, in `--ink` at about 70 percent opacity.
2. WHILE the Action_Menu is open, THE Compose_Screen SHALL place the Action_Menu and the Scrim so that neither covers any part of the Brass_Key.
3. WHILE the Action_Menu is open, THE Brass_Key SHALL respond to presses in the same way as when the menu is closed.
4. WHILE the Action_Menu is open on a Phone_Viewport, THE Action_Menu SHALL fit above the Brass_Key without its own scrolling for the full item list at 360x640.
5. THE Scrim SHALL carry no pointer handler and SHALL NOT be a scan target, so that dismissal remains through a long hold or the Back item.
6. THE Action_Menu SHALL keep its highlight (4 px `--brass` border, scale-up and pointer mark), its items, its scan behaviour and its accessible roles.
7. WHILE Reduced_Motion is on, THE Action_Menu SHALL appear without a transition and without scaling the highlighted item.

### Requirement 14: Desktop layout

**User Story:** As a helper or partner using a laptop, I want a balanced two-column layout, so that the message is large and the key is easy to see.

#### Acceptance Criteria

1. WHILE the viewport is a Desktop_Viewport, THE Compose_Screen SHALL centre a two-column layout no wider than 1200 px.
2. WHILE the viewport is a Desktop_Viewport, THE Compose_Screen SHALL place the Header, Conversation_Log, Message_Line and Suggestion_Strip in the left column.
3. WHILE the viewport is a Desktop_Viewport, THE Compose_Screen SHALL place the Morse_Tree, Tape, Meter_Row, Status_Text and Brass_Key in the right column.
4. WHILE the viewport is a Desktop_Viewport, THE Compose_Screen SHALL align the tops of both columns and the bottoms of both columns, and SHALL leave no empty corner of the layout.
5. WHILE the viewport is a Desktop_Viewport, THE Morse_Tree SHALL render larger than on a Phone_Viewport, using the Tree_Layout for its wider width.
6. WHILE the viewport is a Desktop_Viewport, THE Message_Line SHALL meet Requirement 3.1 and THE Brass_Key SHALL meet Requirement 10.8.
7. WHILE the viewport is a Desktop_Viewport, THE Compose_Screen SHALL fit its content in the viewport height at 1280x800 with no page scroll, at the default text scale.
8. WHEN the viewport width is between 768 and 1023 px, THE Compose_Screen SHALL use the Phone_Viewport layout in a Content_Column no wider than 640 px, centred.

### Requirement 15: Welcome screen

**User Story:** As an operator, I want the first screen to feel like the same instrument as Compose, so that the app looks like one considered thing.

#### Acceptance Criteria

1. THE Welcome_Screen SHALL keep its existing words, heading and accessible name unchanged.
2. THE Welcome_Screen SHALL draw a fine `--brass` rule under the Wordmark.
3. THE Welcome_Screen SHALL draw the word "SOUNDER" in Morse as small dots and bars along the rule, drawn as shapes (circles and bars) and using the engine's code table for each letter.
4. THE Welcome_Screen SHALL expose the Morse drawing to screen readers as decorative, or with the text "SOUNDER in Morse code", and not as 40 separate items.
5. THE Welcome_Screen SHALL draw a quiet hint of the Brass_Key's Knob shape near the prompt, in Design_Tokens only.
6. THE Welcome_Screen SHALL be static: it SHALL use no animation or transition, with or without Reduced_Motion.
7. THE Welcome_Screen SHALL keep the first-press behaviour that moves to Compose, and SHALL add no scan target or pointer-only control.

### Requirement 16: Screenshots

**User Story:** As a reviewer, I want screenshots of every changed state at the three review sizes, so that I can judge the design without running the app.

#### Acceptance Criteria

1. THE Screenshot_Set SHALL contain a PNG of the Welcome_Screen, of Compose empty, of Compose mid-letter with the switch held (Hold_Meter filling and the tree path lit), of Compose with a few words typed and two spoken messages in the Conversation_Log, and of Compose with the Action_Menu open.
2. THE Screenshot_Set SHALL contain each of those five states at each of the three Review_Viewports, which makes fifteen files.
3. THE Screenshot_Set SHALL be saved in `docs/screenshots/`, with file names that state the state and the size, such as `compose-menu-open-390x844.png`.
4. THE Screenshot_Set SHALL be produced by a Playwright script that drives the app with switch key events only.
5. IF a screenshot shows clipped, overlapping or overflowing content, THEN THE reviewer SHALL record the defect and the implementer SHALL fix it before the feature is called done.
6. THE README SHALL reference the Screenshot_Set and the command that regenerates it.

### Requirement 17: Tree layout property test

**User Story:** As a maintainer, I want a property test on the tree layout, so that a future change cannot bring back overlapping or clipped nodes.

#### Acceptance Criteria

1. THE Tree_Layout SHALL have a property test named `tree-layout.property.test.ts`, next to the Tree_Layout module.
2. FOR ALL available widths from 320 to 1440 px and all sequences up to nine elements, THE property test SHALL assert that the distance between every pair of Node centres is at least the sum of their radii.
3. FOR ALL available widths from 320 to 1440 px and all sequences up to nine elements, THE property test SHALL assert that every Node, including its stroke, lies inside the tree's bounds.
4. FOR ALL available widths from 320 to 1440 px, THE property test SHALL assert that the radius of a Node never increases from one level to the next level down.
5. FOR ALL available widths from 320 to 1440 px, THE property test SHALL assert that the Tree_Layout returns the same output for the same input.
6. THE property test SHALL cover every integer width from 320 to 1440 for the empty sequence, as an exhaustive example test, in addition to the generated cases.
7. WHEN the property test finds a failing case, THE maintainers SHALL keep the shrunk counter-example as a regression test, as the project's testing rules require.

### Requirement 18: Accessibility and one-switch checks

**User Story:** As an operator who relies on a single switch, I want the redesign to keep every accessibility property, so that nothing I rely on is lost.

#### Acceptance Criteria

1. THE end-to-end suite SHALL run an axe scan on the Welcome_Screen and on the Compose_Screen in its empty, mid-letter, message-and-log and menu-open states, at each of the three Review_Viewports, with zero violations in the default theme.
2. THE axe scans SHALL include the colour-contrast rule.
3. THE end-to-end suite SHALL run the axe scan on the Compose_Screen in the High contrast and Paper themes at 390x844 with zero violations.
4. THE Compose_Screen and Welcome_Screen SHALL remain fully operable with only keydown and keyup of the switch key, with no new pointer-only or keyboard-only control.
5. THE Compose_Screen SHALL keep every existing live region, with no change to the text announced for a letter, a suggestion, a spoken message or a rejected sequence.
6. THE Compose_Screen SHALL make no element flash more than three times per second, including the Caret, the glow and the Scrim.
7. THE Compose_Screen SHALL keep a visible text equivalent for each cue that depends on colour alone, including the lit path, the current zone and the rejected sequence.
8. WHILE Reduced_Motion is on, THE Compose_Screen and Welcome_Screen SHALL show no glow, no blink, no pulse and no gliding movement.

### Requirement 19: Regression and project constraints

**User Story:** As a maintainer, I want the redesign to leave the build green and the constraints intact, so that it can be merged safely.

#### Acceptance Criteria

1. WHEN `npm run check` is run after the change, THE project SHALL pass typecheck, lint and unit tests with no failures.
2. WHEN `npm run test:e2e` is run after the change, THE project SHALL pass every existing end-to-end test.
3. WHERE a test depends on markup that this feature changes, THE implementer SHALL update the test to assert the same behaviour against the new markup, and SHALL NOT weaken or delete the assertion.
4. THE feature SHALL add no runtime dependency.
5. THE feature SHALL load fonts only from the installed `@fontsource/fraunces`, `@fontsource/atkinson-hyperlegible` and `@fontsource/ibm-plex-mono` packages, with only the weights and subsets the screens use, and SHALL make no network request at runtime.
6. THE feature SHALL keep the initial JavaScript under 200 kB gzipped.
7. THE feature SHALL keep the layering rules: the Tree_Layout and any time-formatting helper SHALL contain no React import, and no engine or compose module SHALL import from `ui/`.
8. THE feature SHALL read time only from injected values, such as the log entry `timestamp`, and SHALL NOT call `Date.now()`, `performance.now()` or `setTimeout` in any engine or compose module.
9. THE feature SHALL record any new Design_Token in `src/ui/theme.css`, in each of the three themes, and SHALL leave the token names in `design-language.md` unchanged.
10. WHEN the structure, commands or features described in the README change, THE README SHALL be updated to match.
