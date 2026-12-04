# Requirements Document

## Introduction

This is the last pass before submission. The aim is a calm, finished and coherent Sounder on a phone and on a laptop, in all three themes, that a design-literate judge remembers. The earlier specs added the features. The first-impressions spec added the Welcome demonstration, the tour, the hints and the laptop layout, and its tests stay green. This spec does not redo that work. It covers six items and nothing else:

1. **Consistency.** Every screen and overlay shares one header, spacing scale, type scale, scan highlight and focus treatment with Compose.
2. **Microcopy.** Every visible string, aria label and status sentence follows one voice and one vocabulary.
3. **Motion and feel.** Presses feel instant, and reduced motion removes everything that is not an essential state change.
4. **Performance.** The initial JavaScript stays under 200 kB gzipped, and Compose does not shift layout.
5. **Signature moments.** Three short moments that report state: an ink stamp, a paper slip and a lamp glow.
6. **Presentation images.** A cover image, a link-preview image and a refreshed app icon, all made by a script from real screenshots of the running app.

Two visual checks (after items 1 and 5), the build-log records, the screenshot regeneration and the test gate close the work. The code keeps the shape the code-health and first-impressions specs set: pure navigators, thin connectors, shared helpers in `src/ui/shared`, the shared grid in `desktop-layout.css`, no per-screen copies, and knip clean.

### Facts this spec rests on

Checked against the working tree while writing this spec.

- `src/ui/theme.css` declares the colour tokens, the spacing scale (`--space-hair`, `--space-1` to `--space-6`, `--gutter`), the fonts and the key and content sizes. It declares no type scale, no radius scale and no focus ring.
- Across `src/**/*.css` there are 109 `font-size` declarations, 61 of them with a literal `rem` or `px` value. There are 28 `border-radius` declarations with 15 distinct values (4, 5, 6, 7, 8, 16 and 24 px, 999px, 50% and others). Of the 137 `padding`, `margin` and `gap` declarations, 48 hold a literal `px` value.
- The 4 px `outline` for keyboard focus is written three times: `.brass-key:focus-visible` (offset 6 px), `.scan-list:focus-visible` and `.log:focus-visible` (offset 2 px), and again for `.alarm-overlay__stop:focus-visible` (offset 3 px).
- The scan highlight ring (`box-shadow: inset 0 0 0 4px var(--color-brass)` with `--color-ink-lift`) is declared three times: `.scan-item.is-highlighted` in `scan-list.css`, `.action-menu__item.is-highlighted` in `compose.css`, and `.scene__menu-item.is-highlighted` in `scene.css`. The action menu row is 44 px tall at 1.5rem and 6 px padding. A scan row is 52 px tall (48 px on a short phone) at 1.25rem and 12 px padding.
- The action menu is a 16 px radius panel with a muted 1.125rem "Menu" title. The scan-list screens use a Fraunces title in `SwitchScreenFrame`. The alarm overlay has its own Stop button (20 px type, 8 px radius, 2 px border), its own status panel and no `Header`. Phrases uses the shared `Header`.
- The key hint line reads "Tap dot · Hold dash · Long hold menu" on Compose and "Tap next · Hold choose · Long hold back" on the scan-list screens. The Learn lesson list and the Compose menu end with "Close". Settings, Phrases, the guide and submenus end with "Back". Settings editors use "Cancel".
- The only press-path animations and transitions in the stylesheets are: the brass key (`transition: transform 80ms linear`, `none` while down), the tape group (`tape-in 120ms linear`, none with `.tape--steps`), and the value ruler marker (`left 100ms linear`). The hold meter fill has no transition. Longer animations exist elsewhere: the Welcome reveal (700 ms), the caret blink (1.2 s steps) and the alarm band pulse (2 s steps).
- `src/ui/theme.css` makes reduced motion shorten every animation and transition to 0.01 ms (both the `prefers-reduced-motion` query and the `.motion-reduced` class). It does not remove them.
- `tools/check-bundle-budget.mjs` measures the initial JavaScript against 200,000 bytes gzipped. The last recorded value (first-impressions 12.1) is 124.0 kB.
- `tests/e2e/suggestions-perf.spec.ts` runs in the Chromium-only `perf` project. There is no layout-shift test. Chromium marks a layout shift that follows a key or pointer event within 500 ms with `hadRecentInput`, and the standard CLS score ignores those entries.
- `vite.config.ts` precaches `**/*.{js,css,html,ico,png,svg,woff2}`, so any PNG in `public/` is precached unless excluded. `BASE_PATH` is `/sounder/`, the deployed address is `https://gameboy-prime.github.io/sounder/` (README), and `index.html` has no Open Graph or Twitter tags.
- `public/icons/icon.svg` is a 64 by 64 ink rounded square holding a brass dot and dash. `npm run icons` renders the PNG set from it with Playwright's Chromium. `npm run icons:check` compares two renders with the committed files. `tools/check-pwa-build.mjs` checks the maskable safe zone.
- `docs/screenshots` has no file for the Phrases screen and none for the alarm overlay. Its names cover Compose, the menu, About, Settings, Learn, the tour, Welcome and the Welcome choices.
- `docs/build-log.md` holds one row per task, with "what changed" and "changed assertions or notes" columns. `npm run screenshots` runs the specs in `tests/e2e/screenshots*.spec.ts` with Space keydown and keyup only, on the fake clock.

### Conflicts with the steering files, and the compliant versions proposed

These need the user's confirmation before design.

1. **Slip duration versus "transitions under 150 ms".** `design-language.md` says to keep transitions under 150 ms. The ink stamp and the lamp glow fit in 150 ms. The paper slip lifting from the message line to the log is a longer travel. Proposed: the stamp and the glow take at most 150 ms, and the slip takes at most 300 ms. It starts only after Speak has already begun and the log entry is already in place, so it never delays a press, a sound or a spoken word. If the user wants the rule kept literally, the slip drops to 150 ms.
2. **`design-language.md` gains a short "Signature moments" section** (stamp, slip, glow, and the rule that each is removed under reduced motion, and that the glow is absent in High contrast). The same file's Motion section says reduced motion means "nothing pulses or glows", which the proposal already honours. The edit is made only if the user confirms.
3. **`tech.md` gains one row in its Commands table** for the media script (`npm run media`). `structure.md` gains `docs/media/` and `tools/media/` in its tree. Both edits are made only if the user confirms.
4. **The `og:image` address.** Link-preview crawlers do not resolve a relative `og:image`, and the request says "relative to the GitHub Pages base path". Proposed: the tag holds an absolute address built from the deployed origin and `BASE_PATH` in one constant, so the path part follows the base path and nothing is fetched by the app.
5. **Moving pictures versus `one-switch.md` rule 4.** The stamp, slip and glow carry no information that is not also in text. The log entry, the tape letter and the lit tree path are all present at once in the document and in the live regions, and the moment only decorates the arrival. Nothing waits on a moment, and no timer is added.

### Decisions made in this spec (please confirm)

1. **Where the numbers go.** The baseline, after-numbers, CLS values and bundle sizes go in `docs/build-log.md` rows, with no new reporting file.
2. **Moment durations.** Stamp 150 ms, slip 300 ms, glow transition 150 ms (see conflict 1). The design may choose shorter values, never longer.
3. **Screenshots for Phrases and the alarm.** The screenshot specs gain one file each for Phrases and the alarm, so the visual check and the README can show every screen the request names. No other screen is added.
4. **Existing tests.** An existing Assertion changes only where it names a string that the microcopy table changes, or a style value that the shared tokens replace. Each change is listed in the build log with its reason. No test is weakened or deleted.
5. **No new dependency.** The media script composes its images with the Playwright Chromium already installed for the tests, in the way `tools/icons/generate-icons.mjs` does.

## Glossary

- **Sounder**: the web app as a whole.
- **Operator**, **Partner**, **Switch**, **Press**, **Tap**, **Hold**, **Long_Hold**, **Element**, **Unit**, **Letter_Pause**, **Scan**: as defined in `structure.md`, `morse-engine.md` and `one-switch.md`.
- **Theme**: one of Telegraph, High contrast or Paper.
- **Reduced_Motion**: the state in which the system asks for reduced motion and the operator has not chosen Off in Settings, or the operator has chosen reduced motion in Settings. The App sets the `.motion-reduced` class on the document root for it.
- **Theme_Tokens**: the custom properties declared once in `src/ui/theme.css`.
- **Type_Scale**: the named font-size steps declared in the Theme_Tokens.
- **Radius_Scale**: the named corner-radius steps declared in the Theme_Tokens.
- **Focus_Ring**: the single focus treatment declared in the Theme_Tokens and one shared rule: a 4 px `--color-paper` outline with one offset.
- **Spacing_Scale**: `--space-hair`, `--space-1`, `--space-2`, `--space-3`, `--space-4`, `--space-6` and `--gutter`.
- **Style_Exceptions**: the list, held in the style-scan test, of literal values allowed outside the scales, each with a one-line reason.
- **Scan_Highlight**: the ring, raised background and pointer mark that mark the highlighted item, declared in `src/ui/shared/scan-list.css`.
- **Shared_Header**: `src/ui/shared/Header.tsx` and the screen title block of `SwitchScreenFrame.tsx`.
- **Action_Menu**: `src/ui/compose/ActionMenu.tsx` and its submenus.
- **Alarm_Overlay**: `src/ui/alarm/AlarmOverlay.tsx`.
- **Screen_Set**: Welcome, the tour, the Welcome choices, Compose, the Action_Menu, Phrases, Settings, Learn (lesson list and a lesson), About and the Alarm_Overlay.
- **UI_Words**: the one table of fixed interface words and what each means (for example Back, Cancel, Close, Speak, Delete), held in one module in `src/ui/shared`.
- **Visible_String**: any text a person can see, hear from a screen reader or have announced: rendered text, `aria-label`, `aria-live` announcements, status sentences, hints, notices and error messages.
- **Empty_State**: a place that has nothing to show yet: the message line, the conversation log, the tape, the suggestion strip, the phrases list, and the learned-words list.
- **Error_State**: a situation the app reports: no speech voices, storage blocked or full, word list failed to load, an update that failed, a camera that is refused, and a stored value that is newer than this build.
- **Press_Feedback**: the key moving, the hold meter filling and the tape marking in response to a down or an up.
- **Signature_Moment**: one of the Ink_Stamp, the Paper_Slip or the Lamp_Glow.
- **Ink_Stamp**: the brief settling of a committed letter onto the Tape.
- **Paper_Slip**: the brief lift of a spoken message from the message line into the conversation log.
- **Lamp_Glow**: the soft light around the lit path of the Morse_Tree.
- **Morse_Tree**, **Tape**, **Hold_Meter**, **Brass_Key**: `MorseTree.tsx`, `Tape.tsx`, `HoldMeter.tsx` and `BrassKey.tsx`.
- **Layout_Shift_Total**: the sum of the `value` of every `layout-shift` performance entry in a test run, counting entries with `hadRecentInput` set, because a keyed test would otherwise hide every shift.
- **Initial_JavaScript**: the entry chunk and everything it imports statically, as measured by `tools/check-bundle-budget.mjs`.
- **Media_Script**: the script in `tools/media/` that makes the cover image and the link-preview image.
- **Cover_Image**: `docs/media/cover.png`, 1500 by 1000 pixels.
- **Preview_Image**: `public/og-image.png`, 1200 by 630 pixels.
- **App_Icon**: `public/icons/icon.svg` and the PNG set generated from it.
- **Lamp_Light**: a faint warm radial light in `--color-brass`, as the Welcome screen's `--color-lamp`.
- **Visual_Check**: one round of screenshots taken with the Playwright MCP server, critiqued against `design-language.md`, then fixed.
- **Check_Sizes**: 390 by 844 and 1280 by 800, in the Telegraph theme only.
- **Build_Log**: `docs/build-log.md`.
- **Check_Command**: `npm run check` (typecheck, ESLint, Prettier check, unit tests and knip).
- **E2E_Command**: `npm run test:e2e`.

## Requirements

### Requirement 1: Constraints that hold for all of this spec

**User Story:** As an operator, I want every polish change to leave my one switch working exactly as before, so that a better look costs me nothing.

#### Acceptance Criteria

1. THE changes of this spec SHALL add no gesture, no timer that carries information, no scan position and no new scan item to any screen.
2. THE Signature_Moments and the images SHALL carry no information that is not also present as text or as a state in the document.
3. THE new stylesheet rules SHALL be written once in shared files (`theme.css`, `scan-list.css`, `desktop-layout.css` or a shared stylesheet in `src/ui/shared`), with no per-screen copy of a shared rule.
4. THE new code SHALL take all time from the injected clock and scheduler, and SHALL call none of `Date.now()`, `performance.now()` or `setTimeout` outside the existing injected services.
5. THE new code SHALL add no runtime dependency, no development dependency and no network request at runtime.
6. THE new code SHALL keep every import direction allowed by the layering arrows of `structure.md`, and `tools/` SHALL NOT be imported by `src/`.
7. THE new code SHALL follow the Code style section of `tech.md`: files under about 300 lines unless the header says why, functions under about 60 lines, logic out of components, comments that explain why, and named exports only.
8. WHEN the Check_Command runs, THE knip step SHALL report no unused file, export, exported type, duplicate export or dependency, with no new ignore.
9. THE tests that the first-impressions spec added SHALL keep passing.

### Requirement 2: Consistency across screens

**User Story:** As a judge, I want every screen to look like part of one instrument, so that nothing reads as a different app.

#### Acceptance Criteria

1. THE Theme_Tokens SHALL declare the Type_Scale, the Radius_Scale and the Focus_Ring once.
2. THE stylesheets in `src/ui` SHALL set `font-size` from the Type_Scale, `border-radius` from the Radius_Scale, and `padding`, `margin` and `gap` from the Spacing_Scale, except for values on the Style_Exceptions.
3. THE style-scan unit test SHALL read every stylesheet in `src/ui` and fail on any literal `font-size`, `border-radius`, `padding`, `margin` or `gap` value that is neither a token nor on the Style_Exceptions.
4. THE Style_Exceptions SHALL be at most 25 entries, each with a reason, and SHALL cover only values computed from the viewport or the content (for example the message line, the tree and tape sizes and the alarm heading).
5. THE Focus_Ring SHALL be declared in one shared rule, and THE Brass_Key, the scan list, the conversation log and the Alarm_Overlay Stop button SHALL each use that rule.
6. THE Scan_Highlight SHALL be declared once, in `scan-list.css`, and THE Scan_List, the Action_Menu and the miniature menu in the Welcome demonstration and tour pictures SHALL each use that one declaration.
7. THE style-scan unit test SHALL fail when any stylesheet other than `scan-list.css` declares an inset 4 px ring for a highlighted item.
8. WHILE the viewport is one of the Check_Sizes, THE Action_Menu row SHALL have the same height and the same type step as a Scan_List row, as read from computed styles in an end-to-end test.
9. THE Action_Menu SHALL name its level (the menu or the submenu) in the shared eyebrow style of the screen label, and SHALL use the Radius_Scale and the Spacing_Scale for its panel.
10. WHILE the viewport is one of the Check_Sizes, THE Shared_Header and the screen title SHALL sit at the same position, within 1 px, on Compose, Phrases, Settings, About, Learn, the tour and the Welcome choices, as read from bounding boxes in an end-to-end test.
11. THE Alarm_Overlay Stop button and status panel SHALL use the Type_Scale, the Radius_Scale, the Spacing_Scale and the Focus_Ring, and SHALL keep the alarm colour only on the heading and the border band.
12. THE hint line under the brass key SHALL use one wording pattern across Compose and the scan-list screens, built from the UI_Words, so that the same gesture is called the same thing on every screen.
13. WHEN a stylesheet change alters a measured value of an existing layout test, THE change SHALL keep that test's tolerance unchanged.

### Requirement 3: Microcopy

**User Story:** As an operator and as a partner, I want every sentence in Sounder to be plain, consistent and useful, so that I never have to decode the interface.

#### Acceptance Criteria

1. THE implementer SHALL list every Visible_String of the Screen_Set in the Build_Log before changing any of them, and SHALL record each change with its old text, its new text and its reason.
2. THE UI_Words module SHALL define one word for each of: leaving a list or screen, leaving a confirmation or an editor without a change, and ending the Action_Menu.
3. THE Visible_Strings SHALL use the UI_Words wherever they name those actions, so that the Learn lesson list, the Compose menu, Settings, Phrases and the guide each end with the word that their kind prescribes.
4. THE Visible_Strings SHALL use sentence case, plain verbs and no exclamation marks.
5. THE Visible_Strings SHALL use the domain words of `structure.md` (operator, partner, switch, press, tap, hold, long hold, element, unit, letter pause, word pause, scan) and SHALL NOT use "user", "patient", "sufferer", "click" or "button" for the switch.
6. THE Visible_Strings SHALL use one name for each thing across all screens, as defined in the UI_Words table (for example one of "Speak" or "Say", one of "Phrases" or "Quick phrases", one of "Delete" or "Remove").
7. THE Visible_Strings SHALL contain no jargon, no abbreviation other than `wpm`, `ms`, `SOS` and the names of keys, and no unexplained Morse term.
8. WHEN an Empty_State is shown, THE Sounder SHALL say what the operator does next, in one short sentence.
9. WHEN an Error_State is shown, THE Sounder SHALL say what happened and what the operator or helper does next, in one sentence, with no error code and no stack text.
10. WHEN a status sentence is announced, THE Sounder SHALL form it as a complete sentence or a short label, with no repeated word and no trailing fragment.
11. THE `aria-label` of every control and region SHALL name the thing and its state in the same words as the visible text.
12. THE unit tests SHALL render each screen of the Screen_Set and fail when any Visible_String has an exclamation mark, a title-case phrase (two or more words that each start with a capital, other than proper names on an allow list), or a word on the banned list.
13. THE unit tests SHALL render each Empty_State and each Error_State and check that its text contains an action phrase from the UI_Words and no banned word.
14. WHEN a changed Visible_String is named in an existing test, THE test SHALL be updated to the new text and the Build_Log SHALL list the change with its reason, and no other Assertion of that test SHALL change.
15. THE README and the About screen text SHALL use the same names for the same features as the screens.

### Requirement 4: Motion and feel

**User Story:** As an operator, I want every press to feel instant and every motion to mean something, so that the app never lags behind my hand.

#### Acceptance Criteria

1. WHEN the switch goes down, THE Brass_Key SHALL show its pressed state, THE Hold_Meter SHALL start, and the sound cue SHALL start, within the same animation frame, as read in an end-to-end test that checks the pressed state after one `requestAnimationFrame`.
2. THE Brass_Key, the Hold_Meter and the Tape SHALL each have no CSS transition or animation longer than 150 ms.
3. THE Brass_Key pressed state SHALL have no transition.
4. THE end-to-end test SHALL read, with `getComputedStyle`, the `transition-duration`, `animation-duration` and `animation-delay` of the Brass_Key (up and down), the Hold_Meter track and fill, and a Tape group, and SHALL fail when a duration is over 150 ms or a delay is over 0.
5. THE style-scan unit test SHALL fail when any `transition` or `animation` in `src/ui` is longer than 150 ms and is not on a short list of named exceptions (the Welcome reveal, the caret blink, the alarm band pulse and the Paper_Slip), each with a reason.
6. WHILE Reduced_Motion is on, THE Brass_Key, the Hold_Meter and the Tape SHALL change state with no interpolation: the key moves at once, the meter steps by zone, and the Tape steps.
7. WHILE Reduced_Motion is on, THE end-to-end test SHALL read computed `transition-duration` and `animation-duration` of the Brass_Key, the Hold_Meter and the Tape and SHALL fail when any is over 0.01 ms.
8. WHILE Reduced_Motion is on, THE Sounder SHALL show no animation other than an essential state change: the pressed key, the meter zone, the tape step, the lit path, the highlight and the Learn or demonstration frames set by their own timelines.
9. WHILE Reduced_Motion is on, THE Sounder SHALL show no Signature_Moment, no Welcome reveal, no caret blink and no alarm band pulse.
10. THE end-to-end test SHALL confirm, with Reduced_Motion on, that `getAnimations()` on Compose, Phrases and the Alarm_Overlay returns no running animation after a letter commits, a message is spoken and the lit path changes.
11. THE Sounder SHALL keep every moving element from changing more than three times a second.

### Requirement 5: Performance

**User Story:** As an operator on a cheap phone, I want Sounder to load light and stay still, so that nothing jumps while I key.

#### Acceptance Criteria

1. THE Initial_JavaScript SHALL stay under 200,000 bytes gzipped, as checked by `tools/check-bundle-budget.mjs` in `npm run build`.
2. THE implementer SHALL record in the Build_Log the Initial_JavaScript size before the first change of this spec and after the last, in kilobytes gzipped.
3. THE word-list chunk SHALL stay outside the Initial_JavaScript, as the budget check already requires.
4. THE end-to-end test for layout shift SHALL run on Compose in Chromium, from a returning-device start, keying a word of at least four letters with Space keydown and keyup only, waiting for the suggestions to appear, and opening and closing the Action_Menu with a Long_Hold.
5. THE layout-shift test SHALL observe `layout-shift` entries from before the first press until after the menu closes, and SHALL sum every entry into the Layout_Shift_Total, including entries with `hadRecentInput` set.
6. THE layout-shift test SHALL fail WHEN the Layout_Shift_Total is 0.02 or more.
7. THE layout-shift test SHALL run at 390 by 844 and at 1280 by 800.
8. THE implementer SHALL record in the Build_Log the Layout_Shift_Total at each size before the first change of this spec and after the last.
9. IF the baseline Layout_Shift_Total is 0.02 or more, THEN THE implementer SHALL find the moving element, fix it by reserving its space, and record the cause and the fix in the Build_Log.
10. THE Signature_Moments SHALL animate only `transform` and `opacity`, or a paint-only property, so that they add nothing to the Layout_Shift_Total.
11. THE `og-image.png` file SHALL be excluded from the service worker precache, so that it adds nothing to the offline download.
12. WHEN the work is complete, THE `npm run check:build` command SHALL pass.

### Requirement 6: Signature moments, shared rules

**User Story:** As an operator and a partner, I want small moments that confirm what just happened, so that the app feels cared for without getting in the way.

#### Acceptance Criteria

1. THE Signature_Moment SHALL start only after the state it reports is already shown in the document, so that the text, the live region and the speech come first.
2. THE Signature_Moment SHALL never delay, queue or replace Press_Feedback, a sound cue, a spoken message or a live-region announcement.
3. THE Signature_Moment SHALL take no pointer events and SHALL cover no scan target, so that no press can be taken by it.
4. WHILE Reduced_Motion is on, THE Signature_Moments SHALL be absent: the element has no animation, and its end state is shown at once.
5. THE Signature_Moments SHALL be declared in one shared stylesheet in `src/ui/shared` with the durations as tokens in `theme.css`.
6. THE durations SHALL be at most 150 ms for the Ink_Stamp and the Lamp_Glow, and at most 300 ms for the Paper_Slip, in line with Decision 2.
7. IF a second Signature_Moment of the same kind starts while the first is running, THEN THE Sounder SHALL start the second at once and end the first.
8. WHEN a Signature_Moment ends, THE element SHALL hold the same box and position as without the moment, within 0.5 px.
9. THE text under a Signature_Moment SHALL meet the contrast ratio of its role (7:1 for the message and the log, 4.5:1 for other text) at every frame of the moment, in every Theme.
10. THE Signature_Moments SHALL use only the Theme_Tokens for colour and SHALL add no ghost, pumpkin, cobweb or skeuomorphic detail.

### Requirement 7: Ink stamp on the tape

**User Story:** As an operator, I want a committed letter to settle onto the tape, so that I see the moment the app accepted it.

#### Acceptance Criteria

1. WHEN a letter commits, THE Tape SHALL show the Ink_Stamp on that letter: the letter settles onto the strip from a slightly raised and slightly lighter state to its final printed state.
2. THE Ink_Stamp SHALL last at most 150 ms.
3. THE Ink_Stamp SHALL apply only to the newly committed letter, and SHALL NOT replay on the letters already printed when the Tape re-renders.
4. THE Ink_Stamp SHALL NOT apply to a rejected sequence, which keeps its struck-through look.
5. WHEN several letters commit within one second, THE Tape SHALL stamp each in turn without changing the order or the position of the letters.
6. THE unit test of the Tape SHALL check that the stamp class is on the newest committed letter only, that a re-render does not add it again, and that it is absent for a rejected sequence.
7. THE end-to-end test SHALL check, with Reduced_Motion on, that no stamp animation runs.

### Requirement 8: Paper slip into the log

**User Story:** As a partner, I want to see the spoken message move into the log, so that I can tell it was said and where to find it.

#### Acceptance Criteria

1. WHEN a message is spoken, THE conversation log SHALL show the new entry at once, and THE Paper_Slip SHALL lift from the message line to that entry.
2. THE Paper_Slip SHALL show the message text on a `--color-paper` slip with `--color-paper-ink` text, in every Theme.
3. THE Paper_Slip SHALL last at most 300 ms.
4. WHILE the Paper_Slip runs, THE message line SHALL be ready for the next letter, and THE operator SHALL be able to press at once with no delay.
5. WHILE the Paper_Slip runs, THE Sounder SHALL keep the log entry, the message line and the live-region announcement in the document and readable.
6. WHERE the conversation log is empty or not shown (a phone with no room for it), THE Paper_Slip SHALL fade out at the message line and SHALL leave the message line and the layout unchanged.
7. THE Paper_Slip SHALL be removed from the document when its animation ends, driven by the animation end event, with no timer.
8. WHEN several messages are spoken within one second, THE Sounder SHALL show at most one slip at a time.
9. THE unit test SHALL check that a spoken message adds exactly one slip, that the slip holds the spoken text, and that the slip is removed when its animation ends.
10. THE end-to-end test SHALL check, with Reduced_Motion on, that no slip is added to the document.

### Requirement 9: Lamp glow on the tree path

**User Story:** As an operator, I want the lit path of the tree to glow like a lamp filament, so that I can find my place from a distance.

#### Acceptance Criteria

1. WHILE a path of the Morse_Tree is lit, THE Morse_Tree SHALL draw the Lamp_Glow around the lit edges and nodes: a soft light in `--color-signal`.
2. THE Lamp_Glow SHALL appear and fade within 150 ms when the lit path changes.
3. THE Lamp_Glow SHALL be in addition to the thicker lit path, so that the path never relies on the glow or on colour alone.
4. WHILE the Theme is High contrast, THE Morse_Tree SHALL draw no Lamp_Glow.
5. WHILE Reduced_Motion is on, THE Morse_Tree SHALL draw no Lamp_Glow.
6. THE Lamp_Glow SHALL NOT pulse, flicker or flash.
7. THE Lamp_Glow SHALL keep every tree letter at 4.5:1 contrast against its node, and SHALL cover no neighbouring letter, in every Theme.
8. THE tree layout properties (no overlap, inside bounds, deeper never larger, deterministic, one height per width) SHALL keep passing, because the glow is drawn outside the layout.
9. THE end-to-end test SHALL check that the glow is present in Telegraph and Paper, and absent in High contrast and under Reduced_Motion.

### Requirement 10: Cover image

**User Story:** As a person building the submission, I want one honest cover image for the gallery, so that a judge sees the real app at a glance.

#### Acceptance Criteria

1. THE Media_Script SHALL write `docs/media/cover.png` at exactly 1500 by 1000 pixels.
2. THE Media_Script SHALL take its pictures from the running app, served locally from the production build under `BASE_PATH`, and SHALL draw no interface element that the app does not show.
3. THE Cover_Image SHALL show the Compose screen at 1280 by 800 with a message half written, and a phone at 390 by 844 beside it that shows a tour card, both in the Telegraph theme.
4. THE Media_Script SHALL reach both states with Space keydown and keyup on the fake clock only, as the screenshot specs do.
5. THE Cover_Image SHALL sit on the `--color-ink` background and carry the wordmark "Sounder" in Fraunces and the tagline "Morse code, brought back as a voice".
6. THE Cover_Image SHALL use the fonts already bundled by the `@fontsource` packages and the Theme_Tokens for colour, with no network access and no new dependency.
7. THE wordmark and tagline SHALL meet 7:1 contrast against the background.
8. THE screenshots in the Cover_Image SHALL be scaled and placed without cropping the screen content or changing its pixels, and SHALL carry at most a plain rounded border and a soft shadow.
9. THE Cover_Image SHALL keep the wordmark, tagline and both screens at least 40 px inside every edge.
10. WHEN the Media_Script is run twice on one machine, THE two Cover_Images SHALL have the same pixel dimensions and show the same message.
11. THE unit test SHALL read the PNG header of `docs/media/cover.png` and fail when the size is not 1500 by 1000.
12. THE README SHALL show `docs/media/cover.png` as the first image, directly under the `# Sounder` heading, with alternative text that describes it.

### Requirement 11: Link-preview image and page tags

**User Story:** As a person sharing the link, I want a clear preview card, so that the first thing a viewer sees is the app.

#### Acceptance Criteria

1. THE Media_Script SHALL write `public/og-image.png` at exactly 1200 by 630 pixels, from a real screenshot of the Compose screen with a half-written message, in the Telegraph theme, with the wordmark and the tagline "Morse code, brought back as a voice".
2. THE Preview_Image SHALL keep all text and the screenshot at least 60 px inside every edge.
3. THE Preview_Image SHALL be at most 300 kB.
4. THE `index.html` SHALL carry `og:title`, `og:description`, `og:image` and `twitter:card` tags, with `twitter:card` set to `summary_large_image`.
5. THE `og:title` SHALL be "Sounder", and THE `og:description` SHALL be the same text as the page `description` meta tag.
6. THE `og:image` value SHALL be the absolute address of `og-image.png` under the deployed origin and `BASE_PATH`, built from constants held in one place (Conflict 4).
7. THE unit test SHALL read `index.html` and fail when any of the four tags is missing, when the `og:description` differs from the page description, or when the `og:image` path does not start with `BASE_PATH`.
8. THE unit test SHALL read the PNG header of `public/og-image.png` and fail when the size is not 1200 by 630.
9. THE service worker precache SHALL NOT list `og-image.png`, and `npm run check:build` SHALL pass.
10. THE tags SHALL cause no request by the app at runtime.

### Requirement 12: App icon with lamp light

**User Story:** As a person installing Sounder, I want an icon that matches the Welcome screen, so that the brand is one thing from the home screen to the first press.

#### Acceptance Criteria

1. THE App_Icon source `public/icons/icon.svg` SHALL draw a faint warm Lamp_Light behind the brass dot and dash: a radial light from the centre of the mark, in `--color-brass` at no more than 24 percent opacity, fading to the `--color-ink` square.
2. THE Lamp_Light SHALL stay inside the 64 by 64 square, and THE dot and dash SHALL keep their current size and position.
3. WHEN `npm run icons` runs, THE script SHALL regenerate every PNG of the icon set from the new `icon.svg`.
4. WHEN `npm run icons:check` runs, THE two fresh renders SHALL be byte-identical to each other and to the committed files.
5. THE maskable icon SHALL keep the dot, dash and the Lamp_Light's visible core inside the maskable safe zone, as `tools/check-pwa-build.mjs` checks.
6. THE dot and dash in `favicon-32.png` SHALL have a contrast ratio of at least 3:1 against the pixel colour next to them, as read by a unit test that decodes the PNG with the existing PNG helper in `tools/icons`.
7. THE Lamp_Light SHALL NOT change the `theme_color` or the manifest.
8. THE icons SHALL be local files, and the app SHALL fetch nothing for them at runtime beyond the precached files.

### Requirement 13: Visual check

**User Story:** As the person preparing the submission, I want the real screens inspected by eye twice, so that the polish holds up in screenshots and in the video.

#### Acceptance Criteria

1. WHEN item 1 (consistency) is finished, THE implementer SHALL run a Visual_Check on the Screen_Set at the Check_Sizes only: Compose, Phrases, the Action_Menu, Settings, a lesson, About and the Alarm_Overlay.
2. WHEN item 5 (signature moments) is finished, THE implementer SHALL run a second Visual_Check on the same screens at the same sizes, with the three Signature_Moments each captured at their midpoint by pausing their animation at half its duration.
3. THE Visual_Check SHALL use the Playwright MCP server and the running app, with no mock.
4. THE Visual_Check SHALL inspect the images closely one at a time, rather than glancing at all of them.
5. WHEN a Visual_Check round finds a defect against `design-language.md` (more than one focal point, an uneven spacing rhythm, edges or baselines out of line, a cramped or empty area, a screen that reads as a different app from Compose, or a moment that obscures content), THE implementer SHALL fix it and SHALL repeat the round once.
6. IF the repeated round still finds a defect, THEN THE implementer SHALL record the defect, the reason it remains and the proposed next step in the Build_Log, and SHALL report it in the final message.
7. THE Visual_Check SHALL leave other sizes and the other Themes to the automated tests.
8. THE Build_Log SHALL record each round: the date, the screens and sizes, each finding and each change, and the result of the repeat.
9. WHERE the Phrases screen or the Alarm_Overlay has no file in `docs/screenshots`, THE screenshot specs SHALL gain one file for each, in Decision 3.

### Requirement 14: Build log

**User Story:** As a judge reading the repository, I want an honest record of what changed and why, so that I can trust the numbers.

#### Acceptance Criteria

1. THE Build_Log SHALL have one row per task of this spec, in the existing column layout.
2. THE Build_Log SHALL list every changed Visible_String with its old text, new text and reason (Requirement 3).
3. THE Build_Log SHALL list every changed existing Assertion with its reason (Decision 4).
4. THE Build_Log SHALL record the Layout_Shift_Total at both Check_Sizes and the Initial_JavaScript size before the first change and after the last (Requirements 5.2 and 5.8).
5. THE Build_Log SHALL record the transition and animation durations that the end-to-end test reads for the Brass_Key, the Hold_Meter and the Tape.
6. THE Build_Log SHALL record each Visual_Check round (Requirement 13.8).
7. THE Build_Log SHALL record the final `npm run check` and `npm run test:e2e` counts and durations beside the first-impressions baseline (295 passed, 42 skipped, 0 failed in 4.1 minutes).
8. THE Build_Log SHALL record every point the implementer is unsure about.

### Requirement 15: Screenshots and README

**User Story:** As a reader of the README, I want the pictures to show the app as it is, so that what I see matches what I open.

#### Acceptance Criteria

1. WHEN all items and both Visual_Checks are done, THE implementer SHALL run `npm run screenshots` and SHALL replace the matching files in `docs/screenshots`.
2. THE README screenshot tables SHALL list exactly the files in `docs/screenshots` that they show, and every path SHALL exist.
3. THE README SHALL describe the Signature_Moments, the Media_Script and the `npm run media` command, and SHALL describe only files and features that exist.
4. THE README structure and command tables SHALL list `tools/media/` and `docs/media/`.
5. WHEN `tools/repository-docs.test.ts` runs, THE test SHALL pass.
6. WHERE the user confirms Conflicts 2 and 3, THE steering files `design-language.md`, `tech.md` and `structure.md` SHALL carry the three lines named there, and no other change.

### Requirement 16: Test and quality gate

**User Story:** As the person judging whether this is done, I want proof that nothing broke, so that I can submit with confidence.

#### Acceptance Criteria

1. WHEN each numbered task group ends, THE Check_Command SHALL pass.
2. WHEN the work is complete, THE Check_Command, including knip, SHALL pass.
3. WHEN the work is complete, THE E2E_Command SHALL pass with no failed test and no more skipped tests than at the start of this spec.
4. THE end-to-end tests SHALL run axe with colour contrast, with no violations, on every screen of the Screen_Set in Telegraph, High contrast and Paper, at rest.
5. THE axe tests SHALL also run on Compose with a Signature_Moment finished, with Reduced_Motion on and off.
6. THE end-to-end tests SHALL drive every flow of this spec with Space keydown and keyup only.
7. THE existing phone-layout test SHALL keep showing no overflow at 360 by 640.
8. THE property tests SHALL keep their runs of at least 100, and no property test SHALL be weakened.
9. IF a test fails, THEN THE implementer SHALL fix the code or raise the conflict, and SHALL NOT weaken or delete the test.
10. WHEN the work is complete, THE Build_Log, the README and the final message SHALL give the unit, property, perf and end-to-end counts before and after.
