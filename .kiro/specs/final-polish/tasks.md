# Implementation Plan: Final polish

## Overview

This plan carries out `design.md` in the order `requirements.md`'s introduction gives: consistency, microcopy, motion and feel, performance, signature moments, then the presentation images, closing with the visual checks, the build log and the final gate. Baselines (bundle size, Layout_Shift_Total, the Visible_String inventory) are recorded before any file in that area changes, so the Build_Log's before/after numbers are honest. Steering file edits (`design-language.md`, `tech.md`, `structure.md`) are **not** part of the earlier groups — they are one small task at the end (group 9), so the rest of this plan can run and be checked without touching files outside `src/`, `tests/`, `tools/`, `docs/`, `public/` and `package.json`.

Rules that apply to every task:

- **No new gesture, scan item or informative timer.** Every task is a shared-stylesheet change, a text change, a CSS-only moment gated by `useReducedMotion()`, a build-time script, or a measurement. None changes `src/engine`, `src/input` or the composer's reducers.
- **Shared, not per-screen.** A rule that applies to more than one screen is declared once in `theme.css`, `scan-list.css`, `desktop-layout.css` or a new shared file in `src/ui/shared`, never copied.
- **Time stays injected.** No new `Date.now()`, `performance.now()` or `setTimeout` outside the existing injected services; the Paper_Slip removes itself on `animationend`, not a timer.
- **No new dependency.** The media scripts reuse the `@playwright/test` Chromium already installed, the same way `tools/icons/generate-icons.mjs` does.
- **Tests are never weakened.** An existing assertion changes only where it names a string this spec's microcopy pass changes, or a style value the shared tokens replace, and each such change is listed in the Build_Log with its reason (Decision 4). A failing property test is a finding: keep its shrunk counter-example as a regression test.
- **File tools only.** Create and edit files with the write and str_replace tools, never shell redirection, so the file hooks run.
- **Small commits.** One logical change per commit with an imperative message, for example "Declare the type scale" or "Add the ink stamp to the tape". Committing is left to the person running the tasks.
- **Knip stays clean** with no new ignore (Requirement 1.8).

## Tasks

- [x] 1. Baselines, before any change
  - [x] 1.1 Record the Initial_JavaScript size and the Layout_Shift_Total
    - Run `npm run build` and record the gzipped Initial_JavaScript size from `tools/check-bundle-budget.mjs`'s output
    - Write (and, for this task only, run once to get a number) the layout-shift measurement described in task 5.1 at both Check_Sizes, recording the Layout_Shift_Total before any other task's code change
    - Write both numbers to `docs/build-log.md`, in a new section for this spec; commit this row alone
    - _Requirements: 5.2, 5.8, 14.4_
  - [x] 1.2 List every Visible_String of the Screen_Set
    - Read every component in `src/ui/**/*.tsx` for the Screen_Set (Welcome, the tour, the Welcome choices, Compose, the Action_Menu, Phrases, Settings, Learn, About, the Alarm_Overlay) and list each rendered text node, `aria-label` and `aria-live` string into a new Build_Log table with columns Screen, Old text, New text, Reason
    - Leave New text and Reason blank; groups 3 and 4 fill them in as they change each string
    - _Requirements: 3.1_
  - [x] 1.3 Record the end-to-end baseline counts
    - Run `npm run test:e2e` and record passed, skipped and failed counts and the duration, beside the first-impressions baseline (295 passed, 42 skipped, 0 failed, 4.1 minutes) already in the Build_Log
    - _Requirements: 14.7, 16.3_

- [x] 2. Item 1: Consistency — shared tokens
  - [x] 2.1 Declare the Type_Scale, Radius_Scale and Focus_Ring tokens in `theme.css`
    - Add `--text-2xs` through `--text-2xl`, `--radius-sm`/`--radius-md`/`--radius-lg`, `--focus-ring-color` and `--focus-ring-width` to the `@theme` block, with the values and comments from the design
    - Make no other change in this task; nothing reads the new tokens yet
    - _Requirements: 2.1_
  - [x] 2.2 Point every `focus-visible` rule at the shared Focus_Ring
    - In `compose.css` (`.brass-key:focus-visible`, `.log:focus-visible`), `scan-list.css` (`.scan-list:focus-visible`) and `alarm.css` (`.alarm-overlay__stop:focus-visible`), replace the literal `outline: 4px solid var(--color-paper)` with `outline: var(--focus-ring-width) solid var(--focus-ring-color)`, keeping each rule's own `outline-offset` unchanged
    - _Requirements: 2.5_
  - [x] 2.3 Make the scan highlight ring one declaration
    - In `scan-list.css`, add the `--highlight-ring`/`--highlight-background` custom properties next to `.scan-item.is-highlighted` and have that rule read them
    - In `compose.css`'s `.action-menu__item.is-highlighted` and `scene.css`'s `.scene__menu-item.is-highlighted`, replace the literal `box-shadow`/`background-color` with `var(--highlight-ring)`/`var(--highlight-background)`
    - _Requirements: 2.6_
  - [x] 2.4 Write the style-scan test for token discipline
    - New `src/ui/shared/style-scan.test.ts`: read every stylesheet under `src/ui`, fail on a literal `font-size`, `border-radius`, `padding`, `margin` or `gap` value that is not a token and not on an in-file Style_Exceptions array (each entry with a one-line reason, the array capped at 25 entries by an assertion on its own length)
    - In the same file, fail when `inset 0 0 0 4px` appears outside `scan-list.css` (Requirement 2.7), and fail when a `transition`/`animation` duration exceeds 150ms and its selector is not on a second short, named exception list (`caret-blink`, `welcome-reveal`, `alarm-band`, and — once task 7 adds it — the Paper_Slip)
    - _Requirements: 2.2, 2.3, 2.4, 2.7, 4.5_
  - [x] 2.5 Rewrite the `font-size` and `border-radius` declarations under `src/ui` to use the tokens
    - Work file by file (`compose.css`, `scan-list.css`, `scene.css`, `settings.css`, `alarm.css`, `welcome.css`, `welcome-choices.css`, `switch-screen.css`, `desktop-layout.css`, `ready-note.css`, `live-region.css`); substitute each literal for the nearest Type_Scale/Radius_Scale step, adding an exception in task 2.4's array only for a value genuinely computed from the viewport or the content
    - Run `style-scan.test.ts` after each file and fix what it finds before moving to the next
    - _Requirements: 2.2, 2.4_
  - [x] 2.6 Add the one hint-line template
    - New `src/ui/shared/key-hint.ts`: `KeyHintZones` and `keyHint(zones)` as in the design
    - Switch `BrassKey.tsx`'s `COMPOSE_KEY_HINT` and `LearnScreen.tsx`'s `LIST_HINT`/`KEYING_HINT` to call it; find every other scan-list screen that builds its own hint string (About, Settings, Phrases) with `grep_search` and switch each to the same function
    - _Requirements: 2.12_
  - [x]* 2.7 Write a unit test for `keyHint`
    - One example per zone-name set already in use, asserting the exact sentence
    - _Requirements: 2.12_

- [x] 3. Item 1: Consistency — Action_Menu, Alarm panel, header position
  - [x] 3.1 Converge Action_Menu row metrics on the Scan_List's
    - In `compose.css`, change `.action-menu__item` to `min-height: 52px; font-size: var(--text-md); padding: 12px 16px;` and its short-phone media-query override to `48px`/`var(--text-md)`, matching `scan-list.css`'s `.scan-item` numbers exactly
    - _Requirements: 2.8_
  - [x] 3.2 Give the Action_Menu title the eyebrow style and name its level
    - Change `.action-menu__title`'s computed style (`compose.css`) to match `.switch-screen__eyebrow`'s (`--text-2xs`, `--color-muted`); have `ActionMenu.tsx` show "Menu" at the top level and the submenu's own name ("More", a confirmation's subject) when one is open, read from `MenuView`
    - Use `--radius-lg` and the Spacing_Scale for the panel's padding and gap
    - _Requirements: 2.9_
  - [x] 3.3 Move the Alarm panel onto the shared tokens
    - In `alarm.css`, change `.alarm-overlay__stop` to `font-size: var(--text-lg)`, `border-radius: var(--radius-md)`, the shared Focus_Ring, and the Spacing_Scale for its padding; do the same for the status panel's type and spacing
    - Keep `--color-alarm` only on `.alarm-overlay__heading` and `.alarm-overlay__band`
    - _Requirements: 2.11_
  - [x] 3.4 Write the consistency end-to-end test (part 1: layout)
    - New `tests/e2e/consistency.spec.ts`: at the Check_Sizes, read `getBoundingClientRect().height` and `getComputedStyle(...).fontSize` for a Scan_List row and an Action_Menu row and assert equality; read the Shared_Header/title position on Compose, Phrases, Settings, About, Learn, the tour and the Welcome choices and assert they sit within 1px of each other
    - _Requirements: 2.8, 2.10_
  - [x] 3.5 Checkpoint: run `npm run check` and the new consistency spec
    - Ensure all tests pass, ask the user if questions arise.

- [x] 4. Item 2: Microcopy
  - [x] 4.1 Add the UI_Words table
    - New `src/ui/shared/ui-words.ts`: the three-entry `UI_WORDS` object (`back`, `cancel`, `close`) as in the design
    - _Requirements: 3.2_
  - [x] 4.2 Write the microcopy lint test
    - New `src/ui/shared/microcopy-lint.test.ts`: render each screen of the Screen_Set, collect text nodes and `aria-label`/`aria-live` strings, and fail on an exclamation mark, a title-case phrase outside a small proper-noun allow-list, or a word from the banned list (`user`, `patient`, `sufferer`, `click`, `button` for the switch)
    - In the same file, render every Empty_State and Error_State and fail when its text has no action phrase from a short allow-list populated from the real strings once task 4.3 settles them
    - _Requirements: 3.12, 3.13_
  - [x] 4.3 Apply the UI_Words and fix non-compliant strings, screen by screen
    - Using the task 1.2 inventory, change each ending-word to the `UI_WORDS` entry its kind prescribes (Learn's lesson list and the Compose menu end with Close or Back per Requirement 3.3; Settings, Phrases and the guide end with Back; editors use Cancel), pick one name for each duplicated thing (Speak vs. Say, Phrases vs. Quick phrases, Delete vs. Remove), remove jargon and abbreviations other than `wpm`, `ms`, `SOS` and key names, and rewrite any Empty_State or Error_State that only describes without instructing
    - Fill in New text and Reason in the task 1.2 Build_Log table as each string changes
    - Run `microcopy-lint.test.ts` after each screen and fix what it finds
    - _Requirements: 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9, 3.10_
  - [x] 4.4 Match every `aria-label` to its visible text
    - Grep `aria-label=` across the Screen_Set's components and correct any label whose wording differs from the adjacent visible text
    - _Requirements: 3.11_
  - [x] 4.5 Update existing tests for every changed string
    - Grep each old string across `src/**/*.test.ts(x)` and `tests/e2e/**/*.spec.ts` before (or immediately after) changing it in task 4.3, update the matching assertion, and list the change with its reason in the Build_Log; change no other assertion in a touched test file
    - _Requirements: 3.14_
  - [x] 4.6 Update the README and About screen text to match
    - Use the same names for the same features as the screens now use
    - _Requirements: 3.15_
  - [x] 4.7 Checkpoint: run `npm run check`
    - Ensure all tests pass, ask the user if questions arise.

- [x] 5. Item 3: Motion and feel
  - [x] 5.1 Audit every `transition`/`animation` under `src/ui`
    - List each declaration's selector and duration; confirm the four press-feedback paths (`brass-key--down`, `hold-meter__fill`, `.tape__group`'s `tape-in`, and, once task 7.2 lands, the Ink_Stamp) are all 150ms or under with no delay
    - Confirm the three longer, already-named animations (`caret-blink`, `welcome-reveal`, `alarm-band`) are the only exceptions beyond the Paper_Slip
    - _Requirements: 4.2, 4.3_
  - [x] 5.2 Write the consistency end-to-end test (part 2: timing and reduced motion)
    - Extend `tests/e2e/consistency.spec.ts`: read `getComputedStyle` `transition-duration`/`animation-duration`/`animation-delay` for the Brass_Key (up and down), the Hold_Meter track and fill, and a Tape group, asserting ≤150ms duration and 0 delay
    - With Reduced_Motion turned on through Settings (Space presses only), re-read the same four and assert ≤0.01ms; call `document.getAnimations()` on Compose, Phrases and the Alarm_Overlay after a letter commits, a message is spoken and the lit path changes, and assert it returns no running animation
    - Await one `requestAnimationFrame` after `page.keyboard.down("Space")` and assert the key shows `data-pressed="true"`
    - _Requirements: 4.1, 4.4, 4.6, 4.7, 4.8, 4.9, 4.10, 4.11_
  - [x] 5.3 Checkpoint: run `npm run check` and `npm run test:e2e`
    - Ensure all tests pass, ask the user if questions arise.

- [x] 6. Item 4: Performance
  - [x] 6.1 Write the layout-shift spec
    - New `tests/e2e/performance-shift.spec.ts` in the `perf` project: install a `PerformanceObserver` for `layout-shift` via `page.addInitScript` before navigation, key a four-letter word from a returning-device start, wait for suggestions, long hold open and closed on the Action_Menu, then sum every entry's `value` (including `hadRecentInput` entries) into the Layout_Shift_Total and assert it is under 0.02, at both Check_Sizes
    - _Requirements: 5.4, 5.5, 5.6, 5.7_
  - [x] 6.2 Fix any moving element the spec finds
    - If the Layout_Shift_Total is 0.02 or more at either size, find the element (the Action_Menu's scrim/panel insertion and the suggestion strip's height change are the likely culprits) and fix it by reserving its space; record the cause and the fix in the Build_Log
    - If it is already under 0.02, record the clean baseline instead
    - _Requirements: 5.9_
  - [x] 6.3 Exclude `og-image.png` from the service worker precache
    - In `vite.config.ts`'s `workbox` options, add `globIgnores: ["og-image.png"]` (additive; no existing pattern removed)
    - Run `npm run check:build` and confirm `check-pwa-build.mjs`'s precache check still passes
    - _Requirements: 5.11, 5.12_
  - [x] 6.4 Record the Initial_JavaScript size after this item's changes
    - Run `npm run build` and record the gzipped size beside the task 1.1 baseline in the Build_Log
    - _Requirements: 5.1, 5.2, 5.3, 14.4_
  - [x] 6.5 Checkpoint: run `npm run check` and `npm run test:e2e`
    - Ensure all tests pass, ask the user if questions arise.

- [x] 7. Item 5: Signature moments
  - [x] 7.1 Add the Signature_Moment duration tokens and shared stylesheet
    - Add `--duration-stamp`, `--duration-slip`, `--duration-glow` to `theme.css`'s `@theme` block
    - New `src/ui/shared/signature-moments.css`: the `ink-stamp`, `paper-slip` and `lamp-glow-in` keyframes and classes, the High-contrast gate on `.lamp-glow`, and `pointer-events: none` on `.paper-slip`
    - Add the Paper_Slip's selector to the style-scan exception list from task 2.4
    - _Requirements: 6.5, 6.6, 6.10_
  - [x] 7.2 Add the Ink_Stamp to the tape
    - In `Tape.tsx`, add the `ink-stamp` class to the group whose `key` equals `groups.at(-1)?.key`, skipped when that group is rejected, applied only when `!reducedMotion`
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 6.4_
  - [x]* 7.3 Write a unit test for the Ink_Stamp class placement
    - Extend `Tape.test.tsx`: the stamp class is present only on the newest `data-testid="tape-group"`, absent after a re-render adds one more letter on the previous newest group, and absent for a rejected sequence
    - _Requirements: 7.6_
  - [x] 7.4 Write the Ink_Stamp property test
    - **Property 1: The newest unrejected group is always the one and only stamp target**
    - Extend `src/ui/compose/tape-window.property.test.ts` with a fast-check test, at least 100 runs, tagged `Feature: final-polish, Property 1: The newest unrejected group is always the one and only stamp target`
    - **Validates: Requirements 7.3, 7.4, 7.6**
  - [x] 7.5 Add `lastSpoken` to the Compose controller
    - Add `lastSpoken: { text: string; id: number } | null` to `ComposeSnapshot` and a `clearSpoken()` method to `ComposeController`; set it (with a bumped `id`) at the controller's existing spoken/`onSpoken` point, alongside the existing `hints.feed({ type: "message-spoken" })` call
    - _Requirements: 8.1_
  - [x] 7.6 Add the Paper_Slip component and wire it into Compose
    - New `src/ui/compose/PaperSlip.tsx`: renders the slip text, `aria-hidden`, removed via `onAnimationEnd` calling `onDone`
    - In `ComposeScreen.tsx`, render it keyed by `snapshot.lastSpoken.id` when `lastSpoken` is set and `!reducedMotion`, positioned between the message line and the log; call `controller.clearSpoken()` from `onDone`
    - Add the `paper-slip--fade` fallback (opacity-only, no translate) for when the log container cannot be found by ref
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7, 8.10, 1.2_
  - [x]* 7.7 Write a unit test for the Paper_Slip
    - A spoken message adds exactly one slip holding the spoken text; a second message spoken before the first slip's animation ends leaves exactly one slip (the new one, by key change); the fallback renders when the log ref is absent
    - _Requirements: 8.8, 8.9_
  - [x] 7.8 Add the Lamp_Glow to the Morse tree
    - In `MorseTree.tsx`, add the `lamp-glow-filter` `<filter>` once per `<svg>` and a CSS rule (in `signature-moments.css`) applying it to `.tree-edge.is-lit, .tree-node.is-lit` via a `lamp-glow` class, gated by theme (not High contrast) and reduced motion in the stylesheet, not in the component
    - Confirm `tree-layout.property.test.ts`'s existing properties still pass unmodified (the filter adds no DOM geometry)
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.8_
  - [x] 7.9 Write the signature-moments end-to-end spec
    - New `tests/e2e/signature-moments.spec.ts`: with Reduced_Motion on, confirm no stamp, slip or glow animation runs after a commit, a spoken message and a lit-path change; confirm the glow is present in Telegraph and Paper and absent in High contrast
    - _Requirements: 7.7, 8.10, 9.9_
  - [x] 7.10 Extend the axe checks across the Screen_Set and themes
    - Run axe with colour contrast on every screen of the Screen_Set in Telegraph, High contrast and Paper, at rest, with no violations; also run it on Compose with a Signature_Moment finished, with Reduced_Motion on and off
    - _Requirements: 16.4, 16.5_
  - [x] 7.11 Run the first Visual_Check round (after item 1) if not already done, then the second (after this item)
    - Using the Playwright MCP server against the running app: the Screen_Set at the Check_Sizes for round 1; the same screens with each Signature_Moment paused at half its duration (via the app's own fake clock, not Playwright's `animations: "disabled"`) for round 2
    - Check every captured image at 360 by 640 for overflow; critique against `design-language.md`; fix a defect and repeat once; if a defect remains, record it, the reason and a proposed next step in the Build_Log and in the final message
    - _Requirements: 13.1, 13.2, 13.3, 13.4, 13.5, 13.6, 13.7, 13.8_
  - [x] 7.12 Checkpoint: run `npm run check` and `npm run test:e2e`
    - Ensure all tests pass, ask the user if questions arise.

- [x] 8. Item 6: Presentation images
  - [x] 8.1 Add `DEPLOYED_ORIGIN` to the shared PWA constants
    - In `tools/pwa-constants.mjs`, add `export const DEPLOYED_ORIGIN = "https://gameboy-prime.github.io";` next to `BASE_PATH`
    - _Requirements: 11.6_
  - [x] 8.2 Add the Open Graph and Twitter tags to `index.html`
    - Add `og:title` ("Sounder"), `og:description` (the same text as the existing `description` meta), `og:image` (the literal value of `` `${DEPLOYED_ORIGIN}${BASE_PATH}og-image.png` ``) and `twitter:card` (`summary_large_image`)
    - New `tools/index-html.test.ts` (or alongside `repository-docs.test.ts`): reads `index.html`, asserts all four tags exist, `og:description` equals the page description, and `og:image` equals the value built from the imported `DEPLOYED_ORIGIN`/`BASE_PATH` constants
    - _Requirements: 11.4, 11.5, 11.6, 11.7, 11.10_
  - [x] 8.3 Add the Lamp_Light to the app icon
    - In `public/icons/icon.svg`, add the `radialGradient` (`#B8923A` at 24% opacity fading to transparent, `r="28"`) between the background rect and the dot/dash, as in the design
    - Run `npm run icons` to regenerate the PNG set, then `npm run icons:check` to confirm determinism
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.7, 12.8_
  - [x] 8.4 Confirm the maskable safe zone and write the favicon contrast test
    - Run `npm run check:build` and confirm `check-pwa-build.mjs`'s existing safe-zone check still passes with the new gradient
    - New `tools/icons/favicon-contrast.test.ts`: add `contrastRatio(rgb1, rgb2)` to `tools/icons/png.mjs`, decode the committed `favicon-32.png` with `decodePng`, sample the dot/dash and an adjacent background pixel, and assert the ratio is at least 3:1
    - _Requirements: 12.5, 12.6_
  - [x] 8.5 Add the shared media capture helper
    - New `tools/media/capture.mjs`: launches `@playwright/test`'s Chromium, starts `vite preview` on an ephemeral port, installs the fake clock, and exposes a `captureScene({ reachCompose, viewport, theme })` helper, following `generate-icons.mjs`'s own Chromium-driving pattern
    - _Requirements: 10.4, 10.6_
  - [x] 8.6 Write the cover image script
    - New `tools/media/cover-image.mjs`: captures Compose at 1280×800 with a half-written message and a 390×844 capture of a Tour card, both in Telegraph, both reached with Space keydown/keyup on the fake clock; composites both onto a 1500×1000 `--color-ink` canvas with the Fraunces wordmark and tagline, each screenshot's pixels unscaled by any resample, a rounded border and soft shadow, everything at least 40px from every edge; writes `docs/media/cover.png`
    - New `tools/media/cover-image.test.ts`: decode the PNG header with `readPngHeader` and assert exactly 1500×1000
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 10.8, 10.9, 10.10, 10.11_
  - [x] 8.7 Write the link-preview image script
    - New `tools/media/og-image.mjs`: one Compose capture scaled to fit 1200×630 with margin, half-written message, Telegraph theme, wordmark and tagline composited the same way; checks its own output is at most 300kB before writing; writes `public/og-image.png`
    - New `tools/media/og-image.test.ts`: decode the PNG header and assert exactly 1200×630
    - _Requirements: 11.1, 11.2, 11.3, 11.9_
  - [x] 8.8 Add the `npm run media` script
    - In `package.json`, add `"media": "node tools/media/cover-image.mjs && node tools/media/og-image.mjs"`
    - Run it once and confirm both images and both new tests pass
    - _Requirements: 10.1, 11.1_
  - [x] 8.9 Add screenshots for Phrases and the Alarm_Overlay
    - Add one `shot("phrases")` call to `tests/e2e/screenshots.spec.ts` (or the Settings/Learn screenshot spec, reached the same way the existing Phrases end-to-end test reaches it) and one `shot("alarm")` call (keying SOS, as `alarm.spec.ts` already does)
    - _Requirements: 13.9_
  - [x] 8.10 Checkpoint: run `npm run check` and `npm run test:e2e`
    - Ensure all tests pass, ask the user if questions arise.

- [x] 9. Steering file edits (deferred)
  - [x] 9.1 Add the three confirmed steering lines
    - `design-language.md`: a short "Signature moments" section naming the Ink_Stamp, the Paper_Slip, the Lamp_Glow, their durations, and that each is removed under Reduced_Motion and the glow is absent in High contrast (Conflict 2, already confirmed by the user)
    - `tech.md`: one row in the Commands table for `npm run media`
    - `structure.md`: `docs/media/` and `tools/media/` in the project tree
    - Make no other change to any steering file
    - _Requirements: 15.6_
  - [x] 9.2 Run `tools/repository-docs.test.ts`
    - Confirm it still passes after the steering edits
    - _Requirements: 15.5_

- [x] 10. Screenshots, README and build log
  - [x] 10.1 Regenerate the screenshots
    - Run `npm run screenshots`; replace the matching files in `docs/screenshots`
    - Make the README screenshot tables list exactly the files they show, with the two new rows for Phrases and the Alarm_Overlay
    - _Requirements: 15.1, 15.2_
  - [x] 10.2 Describe the Signature_Moments and the media script in the README
    - Describe `npm run media`, the Cover_Image and the Preview_Image; describe only files and features that exist
    - List `tools/media/` and `docs/media/` in the README's structure and command tables
    - _Requirements: 15.3, 15.4_
  - [x] 10.3 Finish the Build_Log
    - Confirm every changed Visible_String (task 1.2's table), every changed existing assertion (task 4.5 and any others), the transition/animation durations read by task 5.2, and every Visual_Check round (task 7.11) are recorded
    - _Requirements: 14.1, 14.2, 14.3, 14.5, 14.6_

- [x] 11. Final verification
  - [x] 11.1 Run the full gate and compare with the baselines
    - Run `npm run check` (including knip) and `npm run test:e2e`; confirm no failed test and no more skipped tests than the task 1.3 baseline
    - Confirm the axe checks (task 7.10) show no violations in any theme, with and without Reduced_Motion
    - Confirm the phone-layout test still shows no overflow at 360 by 640
    - Confirm every property test still runs at least 100 iterations and none was weakened
    - _Requirements: 16.1, 16.2, 16.3, 16.4, 16.6, 16.7, 16.8, 16.9_
  - [x] 11.2 Final checkpoint: write the closing summary
    - Record in the Build_Log and the final message the unit, property, perf and end-to-end counts and the end-to-end duration before and after this spec, beside the first-impressions baseline
    - Ensure all tests pass, ask the user if questions arise.
    - _Requirements: 14.7, 16.10_

- [x] 12. Item 7: Say exactly what to press
  - [x] 12.1 Welcome names the real controls
    - Replace "Press anything to wake it." and the key's "Any press begins" with one line, built by `welcomePrompt` in `keyboard-detection.ts`, shown above the key and as the key's own label in the same words: "Press the space bar, or click the brass key" with a keyboard (the configured key's name, not always "space bar"), "Touch the brass key" on a touch device without one; keep "The key fell silent in 1999."
    - `WelcomeScreenDeps` no longer carries `settings`: the words come from the page's press control
  - [x] 12.2 The brass key says how to press it
    - `BrassKey` shows one short line above the gesture line, from `keyLine`: "Space bar or click" with a keyboard, "Touch" on a touch device, nothing for a game controller or a switch; Welcome passes `pressLine={null}` since its one label says it all
    - The gesture line is plain: "Tap: dot · Hold: dash · Hold longer: menu" (`key-hint.ts`), on one line at 360 px (nowrap, `--text-xs`, `--text-2xs` up to 400 px)
    - The source chip names the control ("Space bar" for the keyboard) through `sourceLabel(source, control)`, in the Header as well, so the two chips agree
    - The alarm has no brass key: its instruction names the control instead ("long hold the space bar", "long hold the screen"), through `alarm-text.ts`
  - [x] 12.3 A key that is not the switch
    - `isStrayKey` (`src/input/stray-key.ts`) and `createStrayKeyNotice` (`ui/shared/stray-key-notice.ts`): a printable key, Enter or Backspace that Sounder does not listen to shows "Sounder listens to the space bar only. Press it, or click the brass key." once in each screen's status line (on Welcome, in the prompt line) and in a polite live region, and clears at the next real press (a down of any switch). Tab, Shift-Tab, modifier keys, function keys, Escape, arrows and anything held with Ctrl, Alt or Meta never trigger it
    - It only reads keydown on the window: it never prevents the key, pushes no switch event, sets no timer, and does no work on the press path. It is held back while Settings reads keys on purpose (key capture and the switch check) and while the keyboard source is off
  - [x] 12.4 Wording that assumed a touch screen
    - Compose's empty message ("Press the space bar once for E" / "Touch the key once for E" / "Press your switch once for E"), the tape's empty line ("Press the space bar. Your dots print here."), the "hold" hint and the second tour card name the real control through `pressWords`; the empty message and tape use a smaller size on a phone so the longer sentence fits (and the tape's sentence sits under the guide line)
    - Decision: the microcopy lint banned "click" for the switch (final-polish 3.5). "Click" is now allowed only in "or click" and "click the brass key", where it names the mouse on the key; every other use of the word is still banned, and "Press " and "Touch " count as next steps
  - [x] 12.5 Tests
    - Unit: wording by device (keyboard, own key, touch only, controller, two-switch), `isStrayKey` (which keys trigger), the notice (once, clears on the next press, never prevents, off with the keyboard, held back by Settings), App-level (Welcome and Compose, keys nothing, never delays), the press line, the hint and the tour card by device
    - End to end `stray-key.spec.ts`: Enter and a letter on Welcome and Compose show the line, Space clears it and keys as usual; axe in three themes with the line shown; `phone-layout.spec.ts`: no overlap at 390 by 844 and 360 by 640, and each of the two lines on the key stays on one line
  - [x] 12.6 Screenshots and presentation images
    - `npm run screenshots`, `npm run media`; looked at Welcome and Compose at 1280 by 800 and 390 by 844
  - [x] 12.7 Final gate
    - `npm run format`, then `npm run check` (including knip) and `npm run test:e2e`

- [x] 13. Switch audit
  - The findings are in `docs/reviews/2026-12-04-switch-audit.md` (unchanged); each task below records what was done in that document's Resolution section and in one build-log row
  - [x] 13.1 Finding 1: a long log entry keeps the tree at its minimum size
    - At 360 by 640 a two-line log entry must not shrink the tree's letters below the tree's minimum; the layout test (13.2) pins it
  - [x] 13.2 Finding 2: a long message stays readable
    - The message box grows by a line, or the message text steps down one size, before anything scrolls; the caret line and the line before it stay visible
    - Layout test in `tests/e2e/long-text-layout.spec.ts`: a 40-character message and a 28-character log entry at 360 by 640 and 390 by 844
  - [x] 13.3 Finding 3: the message stays readable while the action menu is open
    - One line of the current message at the top of the menu, in the large message type, if it fits at 360 by 640 with the 12-item menu; otherwise the menu stays as it is and the Resolution says why
  - [x] 13.4 Finding 4: the status line says "Alarm stopped"
    - After the alarm stops, the visible status reads "Alarm stopped" (the live region's text) until the next press
  - [x] 13.5 Finding 5: the status matches the suggestions on screen
    - When the word pause commits a word and the suggestions clear, the status no longer lists them
  - [x] 13.6 Finding 6: keep the tree's bottom row size
    - No code change: the size at 360 px is the tree layout's minimum, pinned by `tree-layout.property.test.ts`; the reason is in the Resolution
  - [x] 13.7 Finding 7: Phrases leaves out an item that cannot be chosen
    - "Add current message" is out of the scan order when there is nothing to add; its reason stays available to screen readers
  - [x] 13.8 Finding 8: the Welcome tape caption fits
    - The demonstration tape's caption is one line inside the tape at 360 px, with the tape's height unchanged
  - [x] 13.9 Resolution, small corrections and final gate
    - Write the Resolution section at the end of the audit document; correct the 2026-12-05 dates in `docs/build-log.md`; update the "press anything to wake it" line in `.kiro/steering/design-language.md`
    - `npm run screenshots`, `npm run media`; `npm run format`, then `npm run check` (including knip) and `npm run test:e2e`; stop every server started

## Notes

- Group 9 (the steering edits) is the only task in this plan that touches a file under `.kiro/steering/`. It is placed last and kept to exactly the three lines the user already confirmed in `requirements.md`'s Decisions section, so it can be skipped or delayed without blocking any other group.
- Property 1 is the only property-based test in this spec; every other acceptance criterion resolved, in the design's prework, to an example-based unit test, an end-to-end test, or "not a new behavior" (see `design.md`'s Correctness Properties section for the full per-criterion reasoning). This is expected for a polish spec and is not a gap.
- Tasks marked with `*` are optional example tests that reinforce a behavior already covered by a required test (the end-to-end consistency, motion, signature-moments and performance specs, and the one property test) — skip them only if time is short, never in place of the required test.
- Task 2.4's style-scan test is written before task 2.5's bulk rewrite so the rewrite has an immediate pass/fail signal file by file, rather than a single large diff checked only at the end.
- Groups 2 to 8 can mostly proceed in the written order; group 7 (signature moments) assumes group 2's single scan-highlight and token declarations exist so the new CSS has one place to add a duration token, and group 8's `npm run media` assumes nothing from groups 2–7 changed the Compose screen's visual content in a way that would make a captured image stale — run group 8 after group 7's checkpoint, as ordered.
- A failing property test is a finding, not noise: keep the shrunk counter-example as a regression test in `tape-window.property.test.ts`.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2", "1.3"] },
    { "id": 1, "tasks": ["2.1"] },
    { "id": 2, "tasks": ["2.2", "2.3", "2.6"] },
    { "id": 3, "tasks": ["2.4", "2.7"] },
    { "id": 4, "tasks": ["2.5"] },
    { "id": 5, "tasks": ["3.1", "3.2", "3.3"] },
    { "id": 6, "tasks": ["3.4"] },
    { "id": 7, "tasks": ["3.5"] },
    { "id": 8, "tasks": ["4.1"] },
    { "id": 9, "tasks": ["4.2"] },
    { "id": 10, "tasks": ["4.3"] },
    { "id": 11, "tasks": ["4.4", "4.5", "4.6"] },
    { "id": 12, "tasks": ["4.7"] },
    { "id": 13, "tasks": ["5.1"] },
    { "id": 14, "tasks": ["5.2"] },
    { "id": 15, "tasks": ["5.3"] },
    { "id": 16, "tasks": ["6.1"] },
    { "id": 17, "tasks": ["6.2", "6.3"] },
    { "id": 18, "tasks": ["6.4"] },
    { "id": 19, "tasks": ["6.5"] },
    { "id": 20, "tasks": ["7.1"] },
    { "id": 21, "tasks": ["7.2", "7.5", "7.8"] },
    { "id": 22, "tasks": ["7.3", "7.4", "7.6"] },
    { "id": 23, "tasks": ["7.7"] },
    { "id": 24, "tasks": ["7.9", "7.10"] },
    { "id": 25, "tasks": ["7.11"] },
    { "id": 26, "tasks": ["7.12"] },
    { "id": 27, "tasks": ["8.1"] },
    { "id": 28, "tasks": ["8.2", "8.3"] },
    { "id": 29, "tasks": ["8.4", "8.5"] },
    { "id": 30, "tasks": ["8.6", "8.7"] },
    { "id": 31, "tasks": ["8.8"] },
    { "id": 32, "tasks": ["8.9"] },
    { "id": 33, "tasks": ["8.10"] },
    { "id": 34, "tasks": ["9.1"] },
    { "id": 35, "tasks": ["9.2"] },
    { "id": 36, "tasks": ["10.1", "10.2"] },
    { "id": 37, "tasks": ["10.3"] },
    { "id": 38, "tasks": ["11.1"] },
    { "id": 39, "tasks": ["11.2"] },
    { "id": 40, "tasks": ["12.1", "12.2", "12.3", "12.4"] },
    { "id": 41, "tasks": ["12.5"] },
    { "id": 42, "tasks": ["12.6"] },
    { "id": 43, "tasks": ["12.7"] },
    { "id": 44, "tasks": ["13.1", "13.2"] },
    { "id": 45, "tasks": ["13.3"] },
    { "id": 46, "tasks": ["13.4", "13.5", "13.6", "13.7", "13.8"] },
    { "id": 47, "tasks": ["13.9"] }
  ]
}
```
