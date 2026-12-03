# Implementation Plan: Compose Design Pass

## Overview

This plan implements the visual and layout pass on Compose and the small Welcome addition, in TypeScript with React, following `design.md`. It starts with design tokens and the `spokenAt` plumbing, then builds the pure `tree-layout.ts` module with its property tests, then reworks each component in turn, then the phone and desktop layout, then Welcome, then end-to-end and axe coverage, then screenshots with a critique-and-fix loop, then the README.

Rules that apply to every task:

- Write and edit every file with the file tools (`fs_write`, `fs_append`, `str_replace`). Never create or change a file with shell redirection, heredocs, `echo >`, `tee`, `sed -i` or similar.
- Commit nothing. Do not run `git add`, `git commit` or any other command that changes git state. Leave all changes in the working tree.
- Ignore the `sounder-kickoff/` folder entirely.
- No task is optional. Every test task must be implemented.
- Do not weaken or delete an existing assertion. When a test depends on changed markup, update it to assert the same behaviour against the new markup.
- Add no runtime dependency. Take every colour from the Design_Tokens in `src/ui/theme.css`.
- The one-switch rule is unchanged. This feature adds no input and no scan target.
- Task 0 comes first and makes the file hooks run. After task 0.1 and 0.2 are done, every later file write must go through the file tools so the `PostFileSave` and related hooks fire.
- Report which hooks you saw run after file-tool writes. In the final message of each top-level task, name every hook that visibly fired (for example `engine-guard`, `build-log`, `offline-guard`, `one-switch-review`, `check-on-stop`, `write-guard`) and say which ones did not fire when you expected them to.
- Each top-level task ends with one new row appended to `docs/build-log.md`, in the existing table format `| date | task | built | notes |`, added with `fs_append`. The row goes in the last sub-task of that top-level task.

## Tasks

- [x] 0. Make the file hooks run (write-guard)
  - [x] 0.1 Add the file-tool rule to `.kiro/steering/tech.md`
    - Add this sentence to the Conventions section, exactly: "Create and edit files with Kiro's file tools (write, str_replace), never with shell redirection such as cat >, echo >, tee or sed -i, so that the file hooks run on every change."
    - Edit with `str_replace` or `fs_append`. Change nothing else in the file
    - _Requirements: none (process task, supports Overview rules)_

  - [x] 0.2 Add the write-guard hook and script
    - Create `.kiro/hooks/write-guard.json` as a `PreToolUse` hook on the shell tools, following the format of the existing hooks in `.kiro/hooks` (`version`, `hooks` array, `name`, `description`, `trigger`, `matcher`, `action` of type `command`, `timeout`). It runs `node tools/hooks/write-guard.mjs`
    - Create `tools/hooks/write-guard.mjs`. It reads the hook event JSON from standard input and takes the shell command from the tool input. It exports a pure function (for example `checkCommand(command)`) and runs it only when executed as the entry point, so the test can import it
    - Block with exit code 2 and one line on standard error telling the agent to use the write tool (`fs_write`, `fs_append`, `str_replace`) instead, when the command writes into `src/`, `tests/` or `tools/` by `>` or `>>` redirection, `tee`, `sed -i` or a heredoc
    - Allow with exit code 0 every command that only reads, runs tests or runs npm, including redirection to `/dev/null` and `2>&1`. Malformed or empty input allows the command
    - _Requirements: none (process task, supports Overview rules)_

  - [x] 0.3 Unit-test the write-guard script
    - Create `tools/hooks/write-guard.test.ts` next to the script with blocked examples (`cat > src/a.ts`, `echo x >> tests/e2e/a.spec.ts`, `tee tools/x.ts`, `sed -i s/a/b/ src/x.ts`, a heredoc into `src/`) and allowed examples (`cat src/a.ts`, `npm run check 2>&1`, `npx vitest --run > /dev/null`, `grep -r foo src`, a redirect to a file outside `src/`, `tests/` and `tools/`)
    - Add a test that feeds a hook event on standard input and checks the exit code and the one-line message
    - Make sure `npm run check` covers the file: `vitest.config.ts` includes `tools/hooks/**/*.test.ts`, and `tsconfig.json` (or a separate tsconfig that `npm run typecheck` uses) and `eslint.config.ts` include `tools/hooks`. `tsconfig.json` currently has `"exclude": [..., "tools"]`, so either narrow that exclusion or add a small tsconfig for `tools/hooks` that `npm run typecheck` also runs. Add the script's types or a `.d.mts` declaration if `strict` needs one
    - Keep `src/` free of any import from `tools/`
    - _Requirements: 19.1_

  - [x] 0.4 Record the finding in `docs/build-log.md`
    - Append with `fs_append` a row in the existing `| date | task | built | notes |` format. State that during the compose-screen build only `check-on-stop` ran, because files were written with shell redirection and so the `PostFileSave` hooks never fired
    - Add the hooks observed to fire in this session after file-tool writes, from what you saw while doing tasks 0.1 to 0.3
    - _Requirements: none (process task, supports Overview rules)_

- [x] 1. Spacing scale and theme tokens
  - [x] 1.1 Add spacing and layout tokens to `src/ui/theme.css`
    - Declare the Spacing_Scale values (8, 16, 24, 32, 48 px, plus a 4 px hairline) and the layout tokens the pass needs (gutter 16 px, Content_Column max widths 640 px and 1200 px, header height 56 px)
    - Declare any other new token in all three themes (Telegraph, High contrast, Paper). Leave existing token names unchanged
    - Confirm only the installed Fraunces, Atkinson Hyperlegible and IBM Plex Mono packages are imported, with only the weights and subsets in use
    - _Requirements: 12.1, 12.2, 12.6, 19.5, 19.9_

  - [x] 1.2 Add a test that no stylesheet or component hard-codes a colour
    - Write `src/ui/theme-tokens.test.ts` that reads `src/ui/**/*.css` and `src/ui/**/*.tsx` and fails on a hex, `rgb(`, `hsl(` or named colour outside `theme.css`
    - Fix any existing violation in `src/ui/compose/compose.css` or the components by switching to a token
    - Append the build-log row for task 1
    - _Requirements: 12.6, 19.9_

- [x] 2. Wall-clock plumbing for log times
  - [x] 2.1 Add `spokenAt` to the data model and controller
    - Add `readonly spokenAt: number` to `LogEntry` in `src/compose/types.ts`, and carry it on the `cmd:speak` input
    - Update `speak()` in `src/compose/composer.ts` to store the supplied `spokenAt` without reading any clock, and leave `timestamp` unchanged
    - Add the `WallClock` interface to `src/ui/compose/compose-controller.ts` and a `wallClock` entry on `ComposeControllerDeps`. Pass `wallClock.now()` with the existing `timestamp` when building `cmd:speak`
    - Construct the real `{ now: () => Date.now() }` in `src/app/services.ts` only. Add a `FakeWallClock` beside `FakeClock` in `src/ui/compose/test-helpers.ts` and in any compose test helper that builds a controller
    - Fix every call site and test that the new required field breaks
    - _Requirements: 2.5, 19.7, 19.8_

  - [x] 2.2 Create `src/ui/compose/clock-time.ts` and its unit tests
    - Implement `formatClockTime(epochMs: number): string`, returning 24-hour zero-padded `HH:MM`, with no React import and no clock read
    - Write `clock-time.test.ts` with fixed timestamps, including midnight rollover and single-digit hour and minute padding
    - _Requirements: 2.5, 19.7_

  - [x] 2.3 Extend composer and controller tests for `spokenAt`
    - In `src/compose/composer.test.ts`, assert `speak()` stores the given `spokenAt` and leaves `timestamp` meaning unchanged
    - In `compose-controller.test.ts`, assert the log entry carries the fake wall clock value
    - Run the existing composer property tests and confirm they still pass with the new field
    - Append the build-log row for task 2
    - _Requirements: 2.5, 19.1, 19.3, 19.8_

- [x] 3. Tree layout module and property tests
  - [x] 3.1 Implement `src/ui/compose/tree-layout.ts`
    - Export `LayoutNode`, `TreeLayout` and `layoutTree(availableWidth, sequence)` as in the design, with no React or DOM import
    - Clamp the width to 320 to 1440, lay out the root and `visibleNodes(sequence)` from `tree-paths.ts`, scale radii from the 17/15/13/11 reference at 390 px with documented minimum and maximum bounds, and place Deep_Level nodes in a clamped zig-zag below the lit base node
    - Return one fixed `height` per width regardless of sequence depth, fitting the 9-element layout. Derive `fontSize` from radius with a floor of 10 px for base levels at 360 px
    - Export the layout from `src/ui/compose/index.ts` only if the existing exports pattern requires it
    - _Requirements: 4.1, 4.4, 4.5, 4.10, 6.1, 6.2, 6.3, 6.4, 6.5_

  - [x] 3.2 Write property test for no overlap
    - Create `src/ui/compose/tree-layout.property.test.ts` with the width generator (320 to 1440) and a sequence generator over dot and dash of length 0 to 9, at least 100 runs
    - **Property 1: Nodes never overlap**
    - **Validates: Requirements 4.2, 6.4, 17.2**

  - [x] 3.3 Write property test for in-bounds nodes
    - Add to `tree-layout.property.test.ts`
    - **Property 2: Nodes stay inside the tree's bounds**
    - **Validates: Requirements 4.3, 6.2, 6.4, 17.3**

  - [x] 3.4 Write property test for radius by depth
    - Add to `tree-layout.property.test.ts`
    - **Property 3: Radius never grows with depth**
    - **Validates: Requirements 4.4, 17.4**

  - [x] 3.5 Write property test for determinism
    - Add to `tree-layout.property.test.ts`
    - **Property 4: Layout is deterministic**
    - **Validates: Requirements 4.1, 17.5**

  - [x] 3.6 Write the exhaustive width sweep and layout unit tests
    - Create `src/ui/compose/tree-layout.test.ts` with an exhaustive loop over every integer width 320 to 1440 for the empty sequence, asserting no overlap and in-bounds
    - Add the 390 px reference example (radii about 17, 15, 13, 11), the 10 px font floor at 360 px, and a same-height check across sequence depths at one width
    - Keep any shrunk counter-example found as a fixed regression case
    - Append the build-log row for task 3
    - _Requirements: 4.4, 4.5, 6.5, 17.6, 17.7_

- [x] 4. Tree rendering
  - [x] 4.1 Rewrite `MorseTree.tsx` as a renderer over `layoutTree`
    - Measure the container width with a `ResizeObserver` hook outside the press handlers. Render `layout.nodes` for cx, cy, r and font size, with a clamped fallback width before the first measurement
    - Draw no node for an unused Slot, or a short faint `--rule` tick only. Draw dot branches as short dotted lines and dash branches as dashed lines in `--rule`
    - Draw the legend under the root, "dot ←  → dash", in IBM Plex Mono
    - Keep every `data-testid`, `data-path`, `data-lit`, `data-next` attribute and the accessible description. Keep the outer height identical whether or not a Deep_Level is drawn
    - _Requirements: 4.1, 4.5, 4.6, 4.7, 4.8, 4.9, 4.10, 4.11, 6.1, 6.3, 6.5_

  - [x] 4.2 Style the lit path, current node and next nodes
    - Draw lit edges in `--signal` at least twice the unlit stroke width, fill the current node with `--signal` with its letter in `--ink`, and outline the two next nodes in `--signal`
    - Add the soft glow only when Reduced_Motion is off. Keep the dashed lit edge and the "not a letter" text for an unmatched sequence
    - Make sure lit state shows a non-colour cue (thicker edge and filled node)
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 18.7, 18.8_

  - [x] 4.3 Update and extend `MorseTree.test.tsx`
    - Keep every existing assertion, updated to the new markup where needed
    - Add assertions for no node on unused slots, the legend text, lit stroke width ratio, the glow absent under Reduced_Motion, and all four base levels present at 320, 360, 390 and 1280 px
    - Append the build-log row for task 4
    - _Requirements: 4.6, 4.7, 4.9, 4.10, 5.1, 5.3, 19.3_

- [x] 5. Header
  - [x] 5.1 Create the Header and wire it into `ComposeScreen.tsx`
    - Add `Header.tsx` (one component per file) with the "Sounder" Wordmark in Fraunces at 20 px or more in `--paper`, and two read-only Status_Chips: the active source and the Speed in wpm (`round(1200 / effectiveTiming(...).unitMs)`)
    - Show "Key" or the configured default source name before any source is used, never an empty chip. Give the chips plain text with labels such as "Input: Keyboard" and "Speed: 5 words per minute". No button, link or pointer control
    - Keep a visible or screen-reader-only level-one heading "Compose". Add the header row to the screen grid. Style chips in `--muted` on `--ink` with a `--rule` outline, header height at most 56 px
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 1.10_

  - [x] 5.2 Write Header tests
    - Create `Header.test.tsx` covering chip text and labels, the default source text, updates when source and timing change in one render, the absence of interactive elements, and the preserved "Compose" heading
    - Append the build-log row for task 5
    - _Requirements: 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 19.3_

- [x] 6. Conversation log
  - [x] 6.1 Rework `ConversationLog.tsx`
    - Show at most the three newest entries, oldest at the top, newest in `--paper` at 24 px or more on phones and 32 px or more on desktop, older entries smaller and in `--muted`, with no opacity used to recede
    - Show `formatClockTime(entry.spokenAt)` beside each entry. Wrap long entries in full. Show "Messages you speak appear here." when empty. Keep the speech-unavailable note and large latest entry
    - Reserve the area so adding an entry does not move the Message_Line or anything below. Keep the accessible name "Conversation log" and the existing test identifiers
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8, 2.9, 2.10_

  - [x] 6.2 Write ConversationLog tests
    - Create `ConversationLog.test.tsx` for entry order and cap of three, size and colour steps, formatted time per entry, empty text, speech-unavailable case, wrapping with no truncation, and preserved accessible name and test identifiers
    - Append the build-log row for task 6
    - _Requirements: 2.1, 2.3, 2.5, 2.6, 2.7, 2.8, 2.10, 19.3_

- [x] 7. Message line
  - [x] 7.1 Rework `MessageLine.tsx`
    - Set text in Atkinson Hyperlegible at 34 px or more on phones and 48 px or more on desktop, multiplied by the text scale, in `--paper`. Show the `--brass` Caret after the last character
    - Blink the Caret no faster than once every 1.2 seconds, steady under Reduced_Motion. Wrap in a fixed-height, overflow-clipped container that keeps the newest lines and the Caret visible without page scroll. Show the existing prompt in `--muted` with the Caret when empty
    - Keep the existing live-region behaviour
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9, 18.6, 18.8_

  - [x] 7.2 Write MessageLine tests
    - Create `MessageLine.test.tsx` for the caret presence and steady state under Reduced_Motion, the empty prompt, the live region, the clipping container, and that the caret stays inside the container for a long message
    - Append the build-log row for task 7
    - _Requirements: 3.3, 3.5, 3.7, 3.8, 3.9, 19.3_

- [x] 8. Tape
  - [x] 8.1 Rework `Tape.tsx`
    - Render a `--paper` strip about 72 px tall at the Content_Column width with a faint lengthwise guide. Draw dots as round marks, dashes as short bars and group letters in IBM Plex Mono, all in `--paper-ink`
    - Add the fixed Print_Head at about 70 percent of the width, newest mark at the head, older marks to the left, with a left-edge fade mask and no clipping elsewhere. Strike through rejected groups in `--alarm`. Show the empty text at 4.5:1 or better against `--paper`
    - Advance in discrete steps under Reduced_Motion. Leave `groupEntries` and `tape-window.ts` logic unchanged. Keep test identifiers and the live announcement of decoded letters
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8, 7.9, 7.10, 7.11_

  - [x] 8.2 Update `Tape.test.tsx`
    - Keep existing assertions. Add assertions for the Print_Head, the rejected-group strike, the empty text, the fade mask, discrete advance under Reduced_Motion, and the live announcement
    - Append the build-log row for task 8
    - _Requirements: 7.4, 7.5, 7.9, 7.10, 7.11, 19.3_

- [x] 9. Hold meter row
  - [x] 9.1 Rework `HoldMeter.tsx` and the Meter_Row
    - Render a 14 px track at the Content_Column width minus the Pause_Ring, zones from `holdMeterBoundaries`, fine tick marks between zones, and "dot", "dash", "menu" small-caps labels under each zone
    - Fill from the left in `--signal` while down, in discrete zone steps under Reduced_Motion. Shorten the visual label when a zone is narrower than its text, keeping the full name as screen-reader text and a zone readout via `aria-valuetext`
    - Place the Pause_Ring at the right end of the row with an accessible label stating it shows the time left before the letter is committed. Leave `hold-meter.ts` math unchanged
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.7, 8.8, 8.9, 8.10, 8.11_

  - [x] 9.2 Update `HoldMeter.test.tsx`
    - Keep existing assertions. Add assertions for zone widths following a timing change in one render, tick marks, zone labels, shortened label with full screen-reader text, Pause_Ring label, and discrete fill under Reduced_Motion
    - Append the build-log row for task 9
    - _Requirements: 8.2, 8.3, 8.4, 8.7, 8.8, 8.9, 8.11, 19.3_

- [x] 10. Status text
  - [x] 10.1 Rework `StatusLine.tsx`
    - Render in Atkinson Hyperlegible at body size in `--muted`, one line, no monospace. Reserve one line of height at all times. Truncate the visible text to fit one line while keeping the full text in the polite live region
    - Name the press zone as "Dot", "Dash" or "Menu" while the switch is down. Keep contrast of 4.5:1 or better in every theme
    - _Requirements: 8.6, 9.1, 9.2, 9.3, 9.4, 9.5, 9.6_

  - [x] 10.2 Write StatusLine tests
    - Create `StatusLine.test.tsx` for the zone names, reserved height when empty, the live region carrying full text when the visible text is shortened, and no monospace font family
    - Append the build-log row for task 10
    - _Requirements: 8.6, 9.2, 9.3, 9.4, 9.6, 19.3_

- [x] 11. Brass key
  - [x] 11.1 Rework `BrassKey.tsx`
    - Draw a rounded plate with a vertical `--brass` gradient, a lighter top edge and a darker bottom edge, a dark round Knob at about 30 percent of plate height with a faint highlight, and the line "Tap dot · Hold dash · Long hold menu" in `--ink` at body size
    - Show the active source as a pill in the top-right corner. While down, move plate and Knob down 3 px, darken the gradient, remove the top highlight and add an inner shadow, with at most an 80 ms transition and none under Reduced_Motion
    - Size the key at one third of the viewport height or more on phones and 280 px or more on desktop. No wood grain, rivets or screws. Keep text contrast at 4.5:1 or better in every theme. Keep `switchTargetProps()`, `role="button"`, `aria-pressed`, the focus indicator and the accessible name
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 10.8, 10.9, 10.10, 10.11, 10.12_

  - [x] 11.2 Update `BrassKey.test.tsx`
    - Keep existing assertions. Add assertions for the hint text, the source pill, the pressed state attributes on down and up, the preserved accessible name and switch-target attributes, and no transition under Reduced_Motion
    - Append the build-log row for task 11
    - _Requirements: 10.3, 10.4, 10.5, 10.11, 10.12, 19.3_

- [x] 12. Suggestion strip row
  - [x] 12.1 Rework `SuggestionStrip.tsx` and add its tests
    - Reserve one row for pills of 40 px or more, laid out for up to three across the Content_Column. Draw nothing visible when empty, and keep every other element still when pills appear or disappear. Add no scan target and no pointer-only control
    - Create `SuggestionStrip.test.tsx` for the reserved height with zero pills, the three-pill layout, and the absence of interactive scan targets
    - Append the build-log row for task 12
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 19.3_

- [x] 13. Action menu scrim
  - [x] 13.1 Rework `ActionMenu.tsx` and its CSS
    - Add a Scrim sibling in `--ink` at about 70 percent opacity that, together with the menu, never covers the Brass_Key. Leave the key responding to presses while the menu is open
    - Fit the full item list above the key without its own scrolling at 360x640. Give the Scrim no pointer handler and no scan role. Keep the 4 px `--brass` highlight, scale-up, pointer mark, items, scan behaviour and roles
    - Under Reduced_Motion, show the menu without a transition and without scaling the highlighted item. Keep any fade slower than three flashes per second
    - _Requirements: 13.1, 13.2, 13.3, 13.4, 13.5, 13.6, 13.7, 18.6_

  - [x] 13.2 Update `ActionMenu.test.tsx`
    - Keep existing assertions. Add assertions for the Scrim element, its lack of handlers and roles, and that the Scrim and menu bounding boxes do not intersect the key's, and no scale or transition under Reduced_Motion
    - Append the build-log row for task 13
    - _Requirements: 13.1, 13.2, 13.5, 13.6, 13.7, 19.3_

- [x] 14. Phone column and desktop layout
  - [x] 14.1 Phone layout in `ComposeScreen.tsx` and `compose.css`
    - Lay out one Content_Column with 16 px gutters and Spacing_Scale gaps only, in the order Header, Conversation_Log, Message_Line, Suggestion_Strip, Morse_Tree, Tape, Meter_Row, Status_Text, Brass_Key. Keep every visible element 16 px or more from the side edges except full-bleed backgrounds and the Scrim
    - Fit the content at 360x640 and 390x844 with no page scroll at the default text scale. At text scale above 100 percent, scale the Message_Line and Conversation_Log and let the Conversation_Log shrink first
    - Use a Content_Column of at most 640 px, centred, from 768 to 1023 px
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5, 12.7, 14.8_

  - [x] 14.2 Desktop layout in `ComposeScreen.tsx` and `compose.css`
    - From 1024 px, centre a two-column layout of at most 1200 px: Header, Conversation_Log, Message_Line and Suggestion_Strip on the left, Morse_Tree, Tape, Meter_Row, Status_Text and Brass_Key on the right. Align the column tops and bottoms with no empty corner
    - Let the tree use its wider layout, meet the 48 px message size and 280 px key height, and fit 1280x800 with no page scroll at the default text scale
    - _Requirements: 14.1, 14.2, 14.3, 14.4, 14.5, 14.6, 14.7_

  - [x] 14.3 Update `ComposeScreen.test.tsx`
    - Keep existing assertions. Add assertions for the DOM order of regions, the Header presence, the "Compose" heading, and the column wrapper classes that drive the desktop layout
    - Append the build-log row for task 14
    - _Requirements: 12.5, 14.2, 14.3, 1.9, 19.3_

- [x] 15. Checkpoint - Ensure all tests pass
  - Run `npm run check`. Ensure all tests pass, ask the user if questions arise.

- [x] 16. Welcome screen
  - [x] 16.1 Rework `WelcomeScreen.tsx`
    - Keep the existing words, heading and accessible name. Add a fine `--brass` rule under the Wordmark and a static SVG of "SOUNDER" in Morse drawn as circles and bars, using `encode()` from the engine for each letter
    - Mark the drawing decorative, or give it one label "SOUNDER in Morse code", not 40 separate items. Add a quiet Knob hint near the prompt using Design_Tokens only
    - Use no animation or transition. Keep the first-press behaviour to Compose and add no scan target or pointer-only control
    - _Requirements: 15.1, 15.2, 15.3, 15.4, 15.5, 15.6, 15.7_

  - [x] 16.2 Write WelcomeScreen tests
    - Create `WelcomeScreen.test.tsx` for the preserved words, heading and name, the rule, the shape counts matching `encode("SOUNDER")`, the single accessible label or decorative marking, and no animation or transition styles
    - Update `src/app/App.test.tsx` if it depends on Welcome markup
    - Append the build-log row for task 16
    - _Requirements: 15.1, 15.3, 15.4, 15.6, 15.7, 19.3_

- [x] 17. End-to-end and axe updates
  - [x] 17.1 Axe scans at the three Review_Viewports
    - Update `tests/e2e/compose-a11y.spec.ts` and `tests/e2e/welcome.spec.ts` to run `@axe-core/playwright` with the colour-contrast rule on Welcome and on Compose empty, mid-letter, message-and-log and menu-open, at 360x640, 390x844 and 1280x800, with zero violations
    - Drive every state with Space keydown and keyup only, using `page.clock` as the existing specs do and `clock.resume()` before axe
    - _Requirements: 18.1, 18.2, 18.4_

  - [x] 17.2 Axe scans in High contrast and Paper themes
    - Add scans of Compose at 390x844 in the High contrast and Paper themes with zero violations, switching theme through the app's own switch-only settings path or by pre-seeding the persisted setting in storage
    - _Requirements: 18.3, 18.2_

  - [x] 17.3 Layout regression checks
    - Add Playwright checks that the action menu and Scrim never intersect the key's bounding box while open, that no page scroll occurs at 360x640, 390x844 and 1280x800, and that a long message clips old lines while the Caret stays visible
    - Add a check that the tree stays inside its box with the path lit to a Deep_Level
    - _Requirements: 3.7, 6.2, 12.4, 13.2, 14.7_

  - [x] 17.4 Update the remaining e2e specs and run the suite
    - Update `compose-keying.spec.ts`, `compose-delete.spec.ts`, `compose-menu.spec.ts` and `compose-speak.spec.ts` for changed markup without weakening any assertion
    - Run `npm run test:e2e` and fix failures in code or tests as the testing rules allow. Append the build-log row for task 17
    - _Requirements: 18.4, 18.5, 19.2, 19.3_

- [x] 18. Screenshots and critique-and-fix loop
  - [x] 18.1 Create the screenshot script
    - Add `tests/e2e/screenshots.spec.ts` (or a script under `tests/e2e/` run by a dedicated Playwright project) that drives the app with switch key events only and writes PNGs to `docs/screenshots/` named like `compose-menu-open-390x844.png`
    - Cover five states (welcome, compose-empty, compose-mid-letter with the switch held, compose-message-and-log with a few words and two spoken messages, compose-menu-open) at 360x640, 390x844 and 1280x800, fifteen files
    - Add an `npm run screenshots` script to `package.json` and keep the screenshot spec out of `npm run test:e2e`, or make it pass without rewriting files unless asked
    - _Requirements: 16.1, 16.2, 16.3, 16.4_

  - [x] 18.2 Capture and critique at 360x640
    - Start the app with `npm run preview` (or ask the user to run it) and use the Playwright MCP tools to resize to 360x640 and view all five states, driving them with Space keydown and keyup only
    - Review each screenshot against the requirements for clipping, overlap, overflow, cramped spacing, contrast and the Print_Head, tree, key and menu layout. Record each defect found
    - Fix every defect in code, rebuild, and capture again. Repeat until a full pass finds no defect. Note the defects and fixes in the build-log row
    - _Requirements: 16.5, 12.3, 12.4, 4.2, 4.3, 7.8, 13.2_

  - [x] 18.3 Capture and critique at 390x844
    - Repeat the Playwright MCP review and fix loop at 390x844 for all five states, including a keyed path that reaches the Deep_Level
    - Re-check 360x640 after any fix that touches shared CSS
    - _Requirements: 16.5, 12.3, 12.4, 6.2, 6.4_

  - [x] 18.4 Capture and critique at 1280x800
    - Repeat the Playwright MCP review and fix loop at 1280x800 for all five states, checking the two-column alignment, empty corners, message and key sizes, and the larger tree
    - Re-check 360x640 and 390x844 after any fix that touches shared CSS
    - _Requirements: 16.5, 14.1, 14.4, 14.5, 14.6, 14.7_

  - [x] 18.5 Regenerate the final Screenshot_Set
    - Run `npm run screenshots` and confirm `docs/screenshots/` holds exactly the fifteen PNGs with state-and-size names, and that the last critique pass of each found no defect
    - Append the build-log row for task 18
    - _Requirements: 16.1, 16.2, 16.3, 16.4, 16.5_

- [x] 19. README update
  - [x] 19.1 Update `README.md`
    - Reference the Screenshot_Set in `docs/screenshots/` with image links for the three review sizes, and state the `npm run screenshots` command that regenerates it
    - Update any structure, commands or feature text that this feature changed
    - Append the build-log row for task 19
    - _Requirements: 16.6, 19.10_

- [x] 20. Final checkpoint - Ensure all tests pass
  - Run `npm run check` and `npm run test:e2e`. Confirm the initial JavaScript is under 200 kB gzipped with `npm run build`, that no runtime dependency was added, and that nothing was committed. Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 19.1, 19.2, 19.4, 19.6_

## Notes

- No task is optional. Property tests and unit tests are required work.
- Every file is written with the file tools, never shell redirection. Nothing is committed.
- Each task references specific requirements for traceability. Checkpoints ensure incremental validation.
- Property tests validate the four universal layout properties. Unit, component and end-to-end tests cover the markup and accessibility work, which has no useful universal properties.
- Tasks run in sequence because most of them share `compose.css`, `ComposeScreen.tsx` or `docs/build-log.md`.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["0.1"] },
    { "id": 1, "tasks": ["0.2"] },
    { "id": 2, "tasks": ["0.3"] },
    { "id": 3, "tasks": ["0.4"] },
    { "id": 4, "tasks": ["1.1"] },
    { "id": 5, "tasks": ["1.2"] },
    { "id": 6, "tasks": ["2.1"] },
    { "id": 7, "tasks": ["2.2"] },
    { "id": 8, "tasks": ["2.3"] },
    { "id": 9, "tasks": ["3.1"] },
    { "id": 10, "tasks": ["3.2"] },
    { "id": 11, "tasks": ["3.3"] },
    { "id": 12, "tasks": ["3.4"] },
    { "id": 13, "tasks": ["3.5"] },
    { "id": 14, "tasks": ["3.6"] },
    { "id": 15, "tasks": ["4.1"] },
    { "id": 16, "tasks": ["4.2"] },
    { "id": 17, "tasks": ["4.3"] },
    { "id": 18, "tasks": ["5.1"] },
    { "id": 19, "tasks": ["5.2"] },
    { "id": 20, "tasks": ["6.1"] },
    { "id": 21, "tasks": ["6.2"] },
    { "id": 22, "tasks": ["7.1"] },
    { "id": 23, "tasks": ["7.2"] },
    { "id": 24, "tasks": ["8.1"] },
    { "id": 25, "tasks": ["8.2"] },
    { "id": 26, "tasks": ["9.1"] },
    { "id": 27, "tasks": ["9.2"] },
    { "id": 28, "tasks": ["10.1"] },
    { "id": 29, "tasks": ["10.2"] },
    { "id": 30, "tasks": ["11.1"] },
    { "id": 31, "tasks": ["11.2"] },
    { "id": 32, "tasks": ["12.1"] },
    { "id": 33, "tasks": ["13.1"] },
    { "id": 34, "tasks": ["13.2"] },
    { "id": 35, "tasks": ["14.1"] },
    { "id": 36, "tasks": ["14.2"] },
    { "id": 37, "tasks": ["14.3"] },
    { "id": 38, "tasks": ["15"] },
    { "id": 39, "tasks": ["16.1"] },
    { "id": 40, "tasks": ["16.2"] },
    { "id": 41, "tasks": ["17.1"] },
    { "id": 42, "tasks": ["17.2"] },
    { "id": 43, "tasks": ["17.3"] },
    { "id": 44, "tasks": ["17.4"] },
    { "id": 45, "tasks": ["18.1"] },
    { "id": 46, "tasks": ["18.2"] },
    { "id": 47, "tasks": ["18.3"] },
    { "id": 48, "tasks": ["18.4"] },
    { "id": 49, "tasks": ["18.5"] },
    { "id": 50, "tasks": ["19.1"] },
    { "id": 51, "tasks": ["20"] }
  ]
}
```
