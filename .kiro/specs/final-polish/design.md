# Design Document

## Overview

This spec is a finishing pass, not a feature. Nothing here adds a gesture, a scan item or a timer that carries information; every acceptance criterion in `requirements.md` is either a shared-stylesheet consolidation, a text and lint pass, a short CSS-only moment, a build-time image, or a measurement recorded in the build log. The six items are done in the order the requirements introduction gives them, because item 2 (microcopy) touches strings that item 1's consistency work also renders, and item 5 (signature moments) needs item 1's single scan-highlight and transition rules in place first so it has one place to add a duration token.

The design keeps the shape the earlier specs set: pure functions with unit or property tests beside them, thin React components that render state, shared CSS in `theme.css`, `scan-list.css` and `desktop-layout.css`, and build-time scripts in `tools/` that reuse the Playwright Chromium already installed rather than a new dependency. Nothing in this spec adds a connector, a navigator or persisted state — there is no new interaction to drive, so there is no new controller.

### Research notes (checked against the working tree)

- **Scan highlight is already declared three times.** `scan-list.css` (`.scan-item.is-highlighted`), `compose.css` (`.action-menu__item.is-highlighted`) and `scene.css` (`.scene__menu-item.is-highlighted`) each write `box-shadow: inset 0 0 0 4px var(--color-brass)` with `background-color: var(--color-ink-lift)`. Requirement 2.6/2.7 asks for one declaration; the other two must become consumers of it, not deletions, because the Action_Menu and the miniature scene menu still need the rule applied to their own markup.
- **Focus ring is already declared four times**, each `outline: 4px solid var(--color-paper)` with a different `outline-offset` (6px on `.brass-key:focus-visible`, 2px on `.scan-list:focus-visible` and `.log:focus-visible`, 3px on `.alarm-overlay__stop:focus-visible`). Requirement 2.5 asks for one rule; the three different offsets mean the shared rule needs to be the outline colour and width only, with `outline-offset` staying a per-element value next to each selector that uses the shared rule (a CSS custom property is the natural way to share the first two without losing the third).
- **No type scale, radius scale or `--space-*`-only discipline exists yet.** `theme.css` declares the spacing scale and sizing tokens already (Requirement 2 facts), but no `font-size` or `border-radius` step names. Introducing `--text-*` and `--radius-*` tokens in `theme.css` and rewriting ~109 `font-size` and ~28 `border-radius` declarations across `src/ui/**/*.css` is the bulk of item 1. A literal value that is genuinely computed from content or viewport (the message line's `calc(max(28px, 1.75rem) * var(--text-scale, 1))`-style rules, the tree and tape SVG-driven sizes, the alarm heading) is the only thing the Style_Exceptions list may hold, capped at 25 entries by Requirement 2.4.
- **The hint line wording already differs by screen on purpose** (`BrassKey.tsx`'s `COMPOSE_KEY_HINT = "Tap dot · Hold dash · Long hold menu"` vs. `LearnScreen.tsx`'s `KEYING_HINT`/`LIST_HINT`), because Compose keys Morse and the scan-list screens scan a list. Requirement 2.12 asks for "one wording pattern," not one sentence: the fix is a single template function that both call, not a shared literal string.
- **The Action_Menu is visually its own thing.** `compose.css`'s `.action-menu` is a 16px-radius panel with its own `.action-menu__title` (1.125rem, muted, no eyebrow) and `.action-menu__item` at 44px/1.5rem/6px padding, while `ScanList.tsx`'s rows are 52px/1.25rem/12px padding (48px on a short phone, matching the existing `@media (max-width: 1023px) and (max-height: 720px)` rule already in `compose.css`). Requirement 2.8/2.9 asks for equal height and type step at the Check_Sizes, and a menu level named in the eyebrow style, not pixel-identical markup. The design keeps `ActionMenu.tsx` and `ScanList.tsx` as separate components (they serve different data: `MenuView` vs. `ScanItemView`) and makes their CSS read from the same tokens, so the measured row height and font-size converge without a merge of the components.
- **The Alarm_Overlay is intentionally outside `SwitchScreenFrame`** (it has no scan list and no Header, by its own header comment, because a scan list would be a second thing a frightened operator could mis-press). Its Stop button and status panel can still take the shared Focus_Ring, Type_Scale, Radius_Scale and Spacing_Scale without joining the frame (Requirement 2.11).
- **Transitions over 150ms today**: the Welcome reveal (700ms, `welcome.css`), the caret blink (1.2s, `compose.css`), the alarm band pulse (2s, `alarm.css`), and the value ruler marker (100ms, under the limit already). Everything on the press path (the brass key's 80ms transform, the tape group's 120ms `tape-in`) is already under 150ms (Requirement 4.2 facts). The Signature_Moments add a fourth named exception (the Paper_Slip at ≤300ms) to the style-scan exception list the design-language edit will name, alongside the three that already exist informally.
- **Reduced motion already blanks every `transition-duration`/`animation-duration` to 0.01ms** via `theme.css`'s media query and `.motion-reduced` class — the mechanism Requirement 4.6–4.9 needs already exists. What is missing is that it is universal: it does not yet *remove* an element (a Signature_Moment must not render at all under reduced motion, not just finish instantly), so the three new components gate on `useReducedMotion()` in JS, the same pattern `Tape.tsx`'s `reducedMotion` prop and `BrassKey`'s picture mode already use.
- **No layout-shift test exists.** `tests/e2e/suggestions-perf.spec.ts` is the only perf spec; it measures task duration, not CLS. The design adds `performance-shift.spec.ts` in the same `perf` project (Chromium only, dependencies on the other projects, as `playwright.config.ts` already wires it), using a `PerformanceObserver` for `layout-shift` entries added through `page.addInitScript` before navigation, read back through `page.evaluate`, matching the pattern Playwright's own docs example for `page.addInitScript` with a later `page.evaluate` readback (Context7 `/microsoft/playwright`).
- **`og:image` must be an absolute URL.** Confirmed against OpenGraph crawler behaviour: `og:image` is resolved as a URI reference against the document's base, but production crawlers for the major platforms do not reliably apply `<base>`/relative resolution the way a browser does, so an absolute URL removes any ambiguity. `BASE_PATH` (`/sounder/`) and the deployed origin (`https://gameboy-prime.github.io`, from `README.md`) already live in `tools/pwa-constants.mjs`; the design adds `DEPLOYED_ORIGIN` next to `BASE_PATH` there, so the one constant file is still the single source `vite.config.ts`, `generate-icons.mjs` and `check-pwa-build.mjs` all read, and the new `tools/media/og-tags.mjs` becomes a fourth reader rather than a new source of truth.
- **The icon is a flat SVG today**: `public/icons/icon.svg` is a 64×64 rect, a circle and a rounded rect, no gradient, no filter. Adding a `radialGradient` for the Lamp_Light is additive and keeps `generate-icons.mjs`'s determinism argument (no text, no animation, no timestamp in Chromium's PNG encoder), so Requirement 12.4's byte-identical check keeps working unmodified.
- **The PNG decode/contrast tooling already exists** (`tools/icons/png.mjs`'s `decodePng`/`readPngHeader`), used by `check-pwa-build.mjs`'s maskable safe-zone check. The design reuses it for the Cover_Image and Preview_Image dimension tests and for the favicon contrast test (Requirement 12.6), rather than adding a PNG-reading dependency.
- **The screenshot specs and the Build_Log/README conventions are already mechanical** (`npm run screenshots` runs `tests/e2e/screenshots*.spec.ts` with `SCREENSHOTS=1`, writes into `docs/screenshots/{name}-{width}x{height}.png`, and the README has one table row per name). Phrases and the Alarm_Overlay need one `shot(...)` call added to the existing specs, not a new spec file, so the existing per-size loop keeps producing matched filenames.
- **Playwright's `page.screenshot({ animations: "disabled" })`** fast-forwards finite CSS animations/transitions to completion and freezes infinite ones at their initial state (Context7 `/microsoft/playwright`), which is not what a "paused at the midpoint" capture needs; the Visual_Check's midpoint captures instead pause the fake clock mid-flight (the app already runs on `page.clock`) and take a normal screenshot, which the existing `tests/e2e/helpers/switch.ts` clock helpers already support without a new Playwright feature.

## Architecture

No import arrow changes. Every new or touched module stays inside the folder `structure.md` already assigns it:

```mermaid
graph RL
  app --> ui
  ui --> compose
  ui --> speech
  ui --> state
  ui --> input
  compose --> engine
  input --> engine
```

- `src/ui/theme.css` gains the Type_Scale, Radius_Scale and a shared Focus_Ring custom property, plus three Signature_Moment duration tokens.
- `src/ui/shared/` gains `ui-words.ts` (the fixed word table), `screen-label.ts`'s sibling `key-hint.ts` (the one hint-line template), `signature-moments.css` (the three moment keyframes and classes), and the style-scan and microcopy-lint unit tests.
- `src/ui/compose/` gains the Ink_Stamp class on `Tape.tsx`'s newest group and the Paper_Slip component fed by `ConversationLog.tsx`.
- `src/ui/compose/MorseTree.tsx` gains the Lamp_Glow as an SVG filter applied only to the lit edges/nodes group.
- `tools/media/` is new: `cover-image.mjs`, `og-image.mjs` and a shared `capture.mjs` that drives a headless page against the production preview with `page.clock`, exactly as `tools/icons/generate-icons.mjs` drives Chromium against a data URL.
- `tools/pwa-constants.mjs` gains `DEPLOYED_ORIGIN`, read by `vite.config.ts` (already reads the file), `index.html`'s build-time tag injector, and the new media scripts.
- `tests/e2e/` gains `performance-shift.spec.ts`, `signature-moments.spec.ts`, `consistency.spec.ts` and two `shot(...)` calls in the existing screenshot specs; no new spec file for Phrases/Alarm screenshots.
- No change to `src/engine`, `src/input`, `src/compose`'s reducers, `src/state` or `src/speech`'s interfaces. `src/compose/types.ts`'s `LogEntry` and `ComposerState` are read-only inputs to the new Paper_Slip; nothing about the composer reducer changes, so no round-trip or reducer property is affected.

```mermaid
graph TD
  subgraph "Item 1: Consistency (shared tokens, one source each)"
    TT["theme.css: --text-*, --radius-*, --focus-ring-color/width"]
    SL["scan-list.css: the one .scan-item.is-highlighted rule"]
    AM["compose.css .action-menu__item / scene.css .scene__menu-item: apply the shared rule"]
    KH["shared/key-hint.ts: one template for the hint line"]
    STYLESCAN["theme-tokens.test.ts (extended) + new style-scan.test.ts"]
    TT --> AM
    SL --> AM
  end
  subgraph "Item 5: Signature moments (CSS-only, gated by useReducedMotion)"
    SM["shared/signature-moments.css"]
    STAMP["compose/Tape.tsx: ink-stamp class on the newest group"]
    SLIP["compose/PaperSlip.tsx: one slip at a time, removed on animationend"]
    GLOW["compose/MorseTree.tsx: SVG glow filter on the lit group"]
    SM --> STAMP
    SM --> SLIP
    SM --> GLOW
  end
  subgraph "Item 6: Media (tools/, Playwright Chromium, no new dependency)"
    CAP["tools/media/capture.mjs: drives the preview server with page.clock"]
    COVER["tools/media/cover-image.mjs -> docs/media/cover.png"]
    OG["tools/media/og-image.mjs -> public/og-image.png"]
    ICON["public/icons/icon.svg: + radialGradient Lamp_Light"]
    CAP --> COVER
    CAP --> OG
  end
```

## Components and Interfaces

### Item 1: Consistency

**Type_Scale, Radius_Scale, Focus_Ring (`src/ui/theme.css`)**

New tokens, declared once in the `@theme` block alongside the existing spacing scale:

```css
/* Type scale: every font-size in src/ui/**.css reads one of these, except a value computed
   from the viewport or the content (the Style_Exceptions list in style-scan.test.ts). */
--text-2xs: 0.8125rem;   /* 13px: help lines, action-menu hint, dense menu rows */
--text-xs: 0.875rem;     /* 14px: setting values, tree legend-adjacent labels */
--text-sm: 1rem;         /* 16px: card descriptions, help text */
--text-base: 1.125rem;   /* 18px: back/cancel rows, muted titles */
--text-md: 1.25rem;      /* 20px: scan-item label, action-menu label (converges the two) */
--text-lg: 1.5rem;       /* 24px: emphasis labels */
--text-xl: 1.75rem;      /* 28px: minimum phone phrase size, message-line floor */
--text-2xl: 2.5rem;      /* 40px: minimum desktop phrase size */

/* Radius scale: every border-radius reads one of these, except a value tied to a pill shape
   (999px/50%, already a recognisable idiom, kept as a named exception). */
--radius-sm: 4px;   /* value-ruler marker's bottom corners, small chips */
--radius-md: 8px;   /* scan-item, action-menu__item */
--radius-lg: 16px;  /* action-menu panel, alarm Stop button */

/* Focus ring: one colour and width; outline-offset stays per element because the brass key's
   6px offset clears its own drop shadow while the scan list, the log and the alarm Stop
   button share 2px/3px against a flatter background. */
--focus-ring-color: var(--color-paper);
--focus-ring-width: 4px;
```

Every `focus-visible` rule becomes `outline: var(--focus-ring-width) solid var(--focus-ring-color); outline-offset: <unchanged per-element value>;` — four call sites edited (`compose.css` twice, `scan-list.css`, `alarm.css`), no new selector, so Requirement 2.13 ("a changed value keeps its tolerance") is met because no measured offset changes.

**One scan-highlight declaration (`scan-list.css`, consumed by `compose.css` and `scene.css`)**

`scan-list.css` keeps `.scan-item.is-highlighted { background-color: var(--color-ink-lift); box-shadow: inset 0 0 0 4px var(--color-brass); }` as the only place that rule's *values* are written. `compose.css`'s `.action-menu__item.is-highlighted` and `scene.css`'s `.scene__menu-item.is-highlighted` are rewritten to `box-shadow: var(--highlight-ring); background-color: var(--highlight-background);` reading two new tokens declared next to the one real rule in `scan-list.css`:

```css
/* scan-list.css */
:root {
  --highlight-ring: inset 0 0 0 4px var(--color-brass);
  --highlight-background: var(--color-ink-lift);
}
.scan-item.is-highlighted {
  background-color: var(--highlight-background);
  box-shadow: var(--highlight-ring);
}
```

`style-scan.test.ts` (new) parses every stylesheet under `src/ui` for the literal pattern `inset 0 0 0 4px` and fails if it appears anywhere outside `scan-list.css` (Requirement 2.7), which is a textual check, not a CSS parser, matching the existing `theme-tokens.test.ts`'s regex-over-files approach.

**One hint-line template (`src/ui/shared/key-hint.ts`, new)**

```ts
/** What each gesture does, named in the operator's own words, built once so Compose and the
 * scan-list screens never phrase the same three gestures two different ways. */
export interface KeyHintZones {
  readonly dot: string;
  readonly dash: string;
  readonly menu: string;
}
export function keyHint(zones: KeyHintZones): string {
  return `Tap ${zones.dot.toLowerCase()} · Hold ${zones.dash.toLowerCase()} · Long hold ${zones.menu.toLowerCase()}`;
}
```

`BrassKey.tsx`'s default becomes `keyHint({ dot: "dot", dash: "dash", menu: "menu" })`; `LearnScreen.tsx`'s two hints become `keyHint({ dot: "dot", dash: "dash", menu: "back" })` (keying) and `keyHint({ dot: "next", dash: "choose", menu: "back" })` (list); every other scan-list screen that builds its own hint string (About, Settings, Phrases) is switched to the same function with its own zone names. The pattern itself — `Tap X · Hold Y · Long hold Z` — becomes the one thing Requirement 2.12 asks every screen to share; the words inside stay screen-specific because the gestures genuinely do different things (keying vs. scanning), which the requirement's own wording ("so that the same gesture is called the same thing") asks for, not identical sentences.

**UI_Words (`src/ui/shared/ui-words.ts`, new)**

```ts
/** The fixed words for actions every screen needs, so Learn, Settings, Phrases, the guide and
 * the Action_Menu end their lists with the word their kind prescribes (Requirement 3.2, 3.3). */
export const UI_WORDS = {
  /** Leaving a list or screen that has no unsaved state: the last item of every scan list
   * that is not a confirmation or an editor. */
  back: "Back",
  /** Leaving a confirmation or a number/value editor with no change made. */
  cancel: "Cancel",
  /** Ending the Action_Menu specifically (it is not a "screen" to leave, it is a panel to
   * close over Compose, which stays visible underneath). */
  close: "Close",
} as const;
export type UiWord = keyof typeof UI_WORDS;
```

This is deliberately a three-entry table, not a rename of every label in the app: Requirement 3.2 names exactly these three actions, and Requirement 3.6 ("one name for each thing," with "Speak"/"Say" and "Phrases"/"Quick phrases" as its own examples) is a separate, per-string decision the Build_Log records case by case (see Microcopy below), not a second table — a table of *every* visible string would duplicate the Build_Log's own "old text / new text / reason" record for no second benefit, and `screenLabel`'s existing one-rule pattern already shows the codebase's convention of a tiny shared function plus callers, not a giant string dictionary.

**Action_Menu level in the eyebrow style (Requirement 2.9)**

`ActionMenu.tsx`'s `<h2 className="action-menu__title">` keeps its own element (it is not inside `SwitchScreenFrame`) but adopts the same visual rule `screenLabel` encodes: the menu's title becomes the eyebrow-style line ("Menu" or, for a submenu, "More" / the submenu's own name) in `--text-2xs`/muted/`--color-muted`, matching `.switch-screen__eyebrow`'s computed style exactly, verified by `tests/e2e/consistency.spec.ts` reading `getComputedStyle` for both class names at the Check_Sizes (Requirement 2.9, 2.10).

**Converging Action_Menu and Scan_List row metrics (Requirement 2.8)**

`compose.css`'s `.action-menu__item` moves from its own `44px`/`1.5rem`/`6px 16px` to `min-height: 52px; font-size: var(--text-md); padding: 12px 16px;` (and the existing short-phone media query's `40px`/`1.25rem` becomes `48px`/`var(--text-md)`), which is exactly `scan-list.css`'s `.scan-item` numbers already use (`52px`/`1.25rem`=`--text-md`/`12px 16px`, `48px` on a short phone). No markup changes; `tests/e2e/consistency.spec.ts` reads both rows' `getBoundingClientRect().height` and `getComputedStyle(...).fontSize` and asserts equality at the Check_Sizes, which is the acceptance criterion's own test method (18.8 "as read from computed styles in an end-to-end test").

**Alarm panel tokens (Requirement 2.11)**

`alarm.css`'s Stop button (`20px` type, `8px` radius, `2px` border) and the status panel move to `font-size: var(--text-lg)` (24px keeps its visual weight as the one large control a carer must find fast — it does not need to shrink to match a menu row, so it reads the nearest token up, not down), `border-radius: var(--radius-md)`, and the shared Focus_Ring. The alarm colour stays only on `.alarm-overlay__heading` and `.alarm-overlay__band`, unchanged.

**Style exceptions (Requirement 2.4)**

Declared as a single exported array in `style-scan.test.ts` itself (not a separate config file, matching `theme-tokens.test.ts`'s self-contained pattern), each entry a selector-plus-property pair with a one-line reason, capped at 25 by a test assertion on the array's own length. Expected entries: the message line's text-scale-aware `calc()` rules (2), the tape and tree SVG-driven inline styles (already inline, not matched by the file scan, so likely zero exceptions needed there), the scan-item phrase sizes' `max(28px, 1.75rem)`/`max(40px, 2.5rem)` (already token-shaped once `1.75rem`→`--text-xl` and `2.5rem`→`--text-2xl` substitute in, which removes two apparent exceptions rather than adding them), the alarm heading's viewport-relative size if one exists, and the hold-meter narrow-zone `34px` pixel threshold (a layout constant, not a type size, so it is outside font-size/radius/spacing scope and not an exception at all). The design expects the final list to be well under 25; the implementer records the actual count and each reason in the Build_Log (Requirement 14 facts already require this for every changed assertion).

### Item 2: Microcopy

**The Visible_String inventory (Requirement 3.1)**

Before any text changes, the implementer runs a read-only grep-and-list pass over the Screen_Set's components (`grep_search` over `src/ui/**/*.tsx` for JSX text nodes, `aria-label`, and string literals passed to components that render text) and writes the full list into a new Build_Log table with columns Screen, Old text, New text (blank until decided), Reason (blank). This is process, not code: no new tool is built for it, because the existing `grep_search`/`read_file` tools already enumerate every `.tsx` file's literals, and a bespoke extractor would be a one-use script with no test coverage of its own — lower value than spending the time on the lint test below, which is what actually enforces Requirement 3.

**Microcopy lint tests (Requirement 3.12, 3.13, new `src/ui/shared/microcopy-lint.test.ts`)**

A render-each-screen test, structurally like `theme-tokens.test.ts` but over rendered output instead of source text: for each screen in the Screen_Set, render it with Testing Library, collect every text node and `aria-label`/`aria-live` string via `container.textContent`-per-element and `getAttribute("aria-label")` sweeps, and assert:

- no `!` character (Requirement 3.4, 3.12),
- no two-or-more-word Title Case phrase outside an allow-list of proper names (`Sounder`, day/month names if any, `IBM Plex Mono` is never user-visible) — implemented as a regex over consecutive capitalised words, Requirement 3.12,
- no word from a banned list (`user`, `patient`, `sufferer`, `click`, `button` when it means the switch) outside quoted operator-facing examples that the codebase itself doesn't produce, Requirement 3.5, 3.12,
- every Empty_State and Error_State string contains at least one verb phrase drawn from a short allow-list (`"Tap the key"`, `"Key a message"`, `"Press"`, `"Choose"`, `"Open Settings"`, etc. — the exact set is populated from the real strings once they're written, so the test is written after the copy, per the requirement's own order: "list every Visible_String... before changing any of them").

This test is example-based, not property-based: it runs against the actual, finite set of screens and strings in the Screen_Set, which is exactly the "simple CRUD/configuration validation" shape the workflow's PBT guidance excludes — there is no "for all inputs" here, because the input space is the fixed set of screens the app has, not an infinite domain.

**Empty_State and Error_State action phrases (Requirement 3.8, 3.9, 3.13)**

Existing examples already mostly comply (`ConversationLog.tsx`'s `"Messages you speak appear here."` names no action; `Tape.tsx`'s `"The tape shows what you key."` likewise). The design updates any that only describe without instructing, cataloged during the inventory pass, each with before/after/reason in the Build_Log.

**`aria-label` parity (Requirement 3.11)**

A targeted grep for `aria-label=` across `src/ui/**/*.tsx` compared against the adjacent visible text; any label using different wording for the same control (checked by eye during the inventory, not automatically — matching visible and accessible names exactly is already partly covered by existing a11y end-to-end tests' accessible-name assertions) is corrected in the same pass.

**Existing-test updates (Requirement 3.14, Decision 4)**

Every unit, property, or end-to-end test that currently asserts an exact string this spec changes is found with `grep_search` for that literal string across `src/**/*.test.ts(x)` and `tests/e2e/**/*.spec.ts` before the string is changed, updated in the same commit, and listed in the Build_Log with its reason. No other assertion in a touched test file changes.

### Item 3: Motion and feel

**Nothing new to build — this item is verification plus three small transition-duration edits.** Requirement 4's acceptance criteria are about *measuring* the existing feedback paths and fixing anything over 150ms, not adding a mechanism (the 0.01ms reduced-motion override already exists, per the research notes). The design's only code change here is auditing every `transition`/`animation` declaration found by the earlier grep (`caret-blink` 1.2s, `welcome-reveal` 700ms, `alarm-band` 2s are kept — they are not press feedback, they are ambient/attention animations already named in Decision 2's exception list) and confirming the four press-feedback paths (`brass-key--down`, `hold-meter__fill`, `.tape__group`'s `tape-in`, and the new Ink_Stamp) are all ≤150ms by construction.

**`style-scan.test.ts` duration check (Requirement 4.5)**

The same new test file that checks the scan-highlight singularity also parses every `transition`/`animation` declaration's duration (a regex over `\d+m?s` following `transition:`/`animation:`/`transition-duration:`/`animation-duration:`) and fails when a value exceeds 150ms and its selector is not on a short, named exception list: `caret-blink` (1.2s), `welcome-reveal` (700ms), `alarm-band` (2s), and the new Paper_Slip (300ms) — four entries, each with the one-line reason already given in the requirements document's Conflict 1 and the existing code comments.

**`tests/e2e/consistency.spec.ts` (new, folds in Requirement 4's runtime checks)**

- Reads `getComputedStyle` timing for the Brass_Key (down and up), the Hold_Meter track and fill, and a Tape group, at rest and after a press, asserting ≤150ms duration and 0 delay (Requirement 4.4).
- With `Reduced_Motion` forced on (via the existing Settings reduced-motion control, driven by Space presses, not a test-only override — the app already exposes this through Settings), re-reads the same four durations and asserts ≤0.01ms (Requirement 4.7).
- Calls `page.evaluate(() => document.getAnimations())` on Compose, Phrases and the Alarm_Overlay after a letter commits, a message is spoken, and the lit path changes, asserting an empty running-animations list under Reduced_Motion (Requirement 4.10).
- Checks the key-down-to-feedback latency within one `requestAnimationFrame` (Requirement 4.1) by awaiting `page.evaluate(() => new Promise(requestAnimationFrame))` immediately after `page.keyboard.down("Space")` and reading `data-pressed="true"` on the key.

All of this is example-based (one representative press, one representative letter, one representative message) because duration and presence-of-running-animation are not properties that vary meaningfully across random inputs — the same CSS rule governs every press, so one example proves the rule and one hundred would prove nothing more. This matches the workflow's own guidance: "does behavior vary meaningfully with input? No → example/integration test."

### Item 4: Performance

**Layout-shift measurement (Requirement 5.4–5.9, new `tests/e2e/performance-shift.spec.ts` in the `perf` project)**

```ts
// Installed once per test via page.addInitScript, before navigation, so no shift before the
// observer attaches is missed (the pattern Playwright's own docs use for early page hooks).
function installLayoutShiftObserver(): void {
  window.__shiftEntries = [];
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) window.__shiftEntries.push(entry.toJSON());
  }).observe({ type: "layout-shift", buffered: true });
}
```

The test opens the app on a returning-device fake clock start (reusing `openApp`/`wake` from `tests/e2e/helpers/switch.ts`), keys a four-letter word with `keyLetters`, waits for suggestions (`SuggestionStrip`'s existing `data-testid`), long-holds to open the menu and long-holds again to close it, then reads `window.__shiftEntries` and sums every entry's `value` — including entries where `hadRecentInput` is true, which Requirement 5.5 explicitly asks for because a switch-driven test's every layout change follows a keyed press within the browser's 500ms "recent input" window, and the standard CLS metric would silently exclude all of them. The test fails when the sum reaches 0.02 (Requirement 5.6), and runs at both Check viewport sizes in a `for` loop over the two sizes within one spec file (Requirement 5.7), each a separate `test(...)` so a failure at one size doesn't hide the other.

If the baseline run (done once, before any other item's code changes, so the number is uncontaminated) is already under 0.02, Requirement 5.9's "find the moving element, fix it" step is skippable and the Build_Log records the clean baseline instead of a fix. If not, the usual culprits in this codebase's own CSS are the Action_Menu's scrim/panel insertion (`position: absolute`, which should not shift surrounding layout) and the suggestion strip's height change when suggestions populate (`SuggestionStrip`'s container likely already reserves a `min-height`, per the "nothing shifts" framing of `one-switch.md` — confirmed or fixed during this task, not assumed here).

**Bundle budget (Requirement 5.1–5.3, 5.11)**

`tools/check-bundle-budget.mjs` is unchanged; the design adds no import to the initial chunk. The Build_Log records the before/after gzipped size (Requirement 5.2). `og-image.png` is kept out of `vite.config.ts`'s `globPatterns` by nature — it is matched by `**/*.png` today, which the PWA plugin would precache — so the design adds an explicit Workbox `globIgnores: ["og-image.png"]` (or renames the glob to exclude it) to satisfy Requirement 5.11; this is the one `vite.config.ts` edit in the whole spec, and it is additive (a new `globIgnores` array, not a removed pattern), so no other precached file is affected and `check-pwa-build.mjs`'s existing precache-completeness check (which checks *required* files are present, not that *extra* files are absent) keeps passing unmodified.

**Signature_Moments touch only `transform`/`opacity` (Requirement 5.10)**

Enforced by writing the three moments' CSS that way from the start (see Item 5 below) rather than by a separate test; the layout-shift spec above is the actual proof, since a `transform`/`opacity`-only animation cannot produce a `layout-shift` entry by definition (the Layout Instability API only fires for box moves, not paint-only changes), so Property/assertion coverage already exists through Requirement 5.4–5.6 without a dedicated unit test duplicating that guarantee.

### Item 5: Signature moments

**Shared stylesheet and tokens (`src/ui/shared/signature-moments.css`, new; `theme.css` duration tokens)**

```css
/* theme.css @theme block */
--duration-stamp: 150ms;
--duration-slip: 300ms;
--duration-glow: 150ms;
```

```css
/* signature-moments.css — declared once, used by Tape.tsx, PaperSlip.tsx and MorseTree.tsx.
 * Every moment animates only transform/opacity (or, for the glow, a paint-only SVG filter
 * region), so none can register a layout-shift entry (Requirement 5.10). */
@keyframes ink-stamp {
  from { transform: translateY(-2px) scale(1.04); opacity: 0.7; }
  to { transform: none; opacity: 1; }
}
.ink-stamp {
  animation: ink-stamp var(--duration-stamp) ease-out both;
}

@keyframes paper-slip {
  from { transform: translateY(0) scale(1); opacity: 1; }
  to { transform: translateY(var(--slip-distance, -24px)) scale(0.92); opacity: 0; }
}
.paper-slip {
  animation: paper-slip var(--duration-slip) ease-in both;
  pointer-events: none; /* Requirement 6.3: takes no pointer events, covers no scan target */
}

@keyframes lamp-glow-in {
  from { opacity: 0; }
  to { opacity: 1; }
}
.lamp-glow {
  animation: lamp-glow-in var(--duration-glow) ease-out both;
}
```

All three classes are added by their component only when `!reducedMotion` (Requirement 6.4) and only in the Telegraph/Paper themes for the glow specifically (Requirement 9.4 — High contrast never shows it, checked with a theme class selector, not a JS branch, so the CSS itself is the single source: `.theme-high-contrast .lamp-glow { display: none; }` in `signature-moments.css`, keeping the "no per-screen copy" rule of Requirement 1.3 because the theme gate lives in the one shared file).

**Ink_Stamp (`src/ui/compose/Tape.tsx`, edited)**

The newest tape group (the one whose `group.key` equals the highest key among `groups`, i.e. the last element of the already-ordered `groups` array) gets `ink-stamp` added to its `<li className="tape__group...">` class list, computed with a `key === groups.at(-1)?.key` check inside the existing `.map`. Because `Tape.tsx` already keys each `<li>` by `group.key` and React only mounts a new node once (an existing, already-rendered group never regains the class, since its `key` prop is stable across re-renders and the class is derived from position within the *current* render, not stored state), a re-render with the same newest group does not replay the animation — unless the newest group is still the same key on a later render, where `ink-stamp` would be re-applied to the same DOM node without the key changing identity, which does *not* restart a CSS animation on an unchanged class list (adding a class that's already present triggers no animationstart). Rejected sequences keep `is-rejected` and never receive `ink-stamp`, matching Requirement 7.4. The unit test (`Tape.test.tsx`, extended) renders a sequence of commits and asserts the class is present only on the newest `data-testid="tape-group"` and absent after a second render with one more letter (it moves to the new newest, and the previous one loses it, which the className computation already guarantees structurally — the test proves the guarantee rather than hand-triggering it).

**Paper_Slip (`src/ui/compose/PaperSlip.tsx`, new; wired from `compose-controller.ts`'s existing `onSpoken` hint feed point and `ConversationLog.tsx`)**

The composer already emits a `"spoken"` event (`composer.ts`'s `logPhrase`/speak path) that `compose-controller.ts` already turns into `hints.feed({ type: "message-spoken" })` (seen in the research: `onSpoken: () => hints.feed(...)`). The design adds one more consumer at the same point: the controller's snapshot gains a `lastSpoken: { text: string; id: number } | null` field (`id` a monotonic counter bumped per spoken message, so React's key can force a fresh mount even if the same text is spoken twice in a row — Requirement 8.8's "at most one slip at a time" is satisfied because a new `lastSpoken.id` unmounts the previous `PaperSlip` by key change, which cancels its still-running animation, before mounting the new one).

```tsx
// src/ui/compose/PaperSlip.tsx
interface PaperSlipProps {
  readonly text: string;
  readonly onDone: () => void; // clears lastSpoken from the snapshot-owning state
}
export function PaperSlip({ text, onDone }: PaperSlipProps) {
  return (
    <p className="paper-slip" aria-hidden="true" onAnimationEnd={onDone} data-testid="paper-slip">
      {text}
    </p>
  );
}
```

`ComposeScreen.tsx` renders `{snapshot.lastSpoken && !reducedMotion ? <PaperSlip key={snapshot.lastSpoken.id} text={snapshot.lastSpoken.text} onDone={() => controller.clearSpoken()} /> : null}` positioned absolutely between the message line and the log in the left column (so it visually travels from one to the other), `aria-hidden` because the same text is already in the log, the live region, and (if speech is on) spoken aloud — the slip adds nothing a screen reader needs (Requirement 1.2, 6.2). Removal is driven by the `animationend`-backed `onAnimationEnd` callback, with no `setTimeout` (Requirement 8.7, and the "time is injected" hard constraint — this is a DOM event, not a timer). Under Reduced_Motion the slip is never rendered at all (the `&& !reducedMotion` guard), which trivially satisfies "no slip added to the document" (Requirement 8.10) without needing the animation-removal path to run.

Where the log is not shown at all (Requirement 8.6 — the requirements document notes a layout where there's no room for it; in the current codebase the log is always rendered, even if empty, so this branch is reachable only if a future layout hides it) the slip still needs a defined behaviour: the design has it check for the log's presence via a ref/testid lookup and, finding none, apply a `paper-slip--fade` modifier (opacity-only fade at the message line, no translate) instead of the travelling variant — cheap to add now, exercised by a unit test with the log container absent, so the behaviour is specified even though today's layout doesn't trigger it.

**Lamp_Glow (`src/ui/compose/MorseTree.tsx`, edited)**

An SVG filter, declared once per `<svg>` (not per-node, so it costs one `<filter>` element regardless of tree depth):

```tsx
<defs>
  <filter id="lamp-glow-filter" x="-50%" y="-50%" width="200%" height="200%">
    <feGaussianBlur stdDeviation="2.5" result="blur" />
    <feMerge>
      <feMergeNode in="blur" />
      <feMergeNode in="SourceGraphic" />
    </feMerge>
  </filter>
</defs>
```

applied via `filter: url(#lamp-glow-filter)` as a CSS rule on `.tree-edge.is-lit, .tree-node.is-lit` scoped to `:not(.theme-high-contrast *)` and the `lamp-glow` class added only when `!reducedMotion`, so the three gates (theme, reduced motion, "in addition to the thicker line") are: the filter is always attached in the markup (cheap, static), the CSS `filter` property is what actually turns it on, and that CSS rule is itself inside the signature-moments stylesheet's theme/motion gates — meaning `MorseTree.tsx` needs no conditional rendering at all, only a static class name, keeping the component's existing pure-render shape (it already computes `isLit` per node for the thicker stroke; the glow rides the same class). Because the glow is a `filter` on existing lit elements rather than new DOM nodes with their own geometry, it cannot change `layoutTree`'s computed positions, so the existing tree-layout properties (no overlap, inside bounds, deeper never larger, deterministic, one height per width) are unaffected by construction (Requirement 9.8) — no new property test is needed for this, only confirmation that `tree-layout.ts` itself is untouched.

**Signature_Moment interaction order (Requirement 6.1, 6.2)**

Each moment's trigger point is chosen to fire only after the state it reports already exists in the document:

- Ink_Stamp: added in the same render as the committed letter already appears in `composer.tape` — React's own render order means the text node and the class are painted together, so "stamp after text" is automatic, not sequenced.
- Paper_Slip: `lastSpoken` is set in the same controller snapshot update that already added the entry to `composer.log` and fired the speech call — same ordering guarantee.
- Lamp_Glow: the `is-lit` class the glow rides already reflects the current `sequence` prop synchronously; the glow's `lamp-glow-in` keyframe is an opacity fade-in on an already-correctly-positioned element, so the lit path's thicker stroke and the glow appear in the same paint, with the glow only animating its own opacity, never delaying the stroke.

No moment is on the input-handling path (Requirement 6.2's "never delay... Press_Feedback"): the Ink_Stamp and Lamp_Glow are CSS classes derived from already-computed render state, and the Paper_Slip's trigger (`lastSpoken`) is set by the controller after the speak call already resolved, which is the controller's existing ordering, unchanged by this design.

### Item 6: Presentation images

**`tools/pwa-constants.mjs` addition**

```js
/** The GitHub Pages origin. Combined with BASE_PATH for an absolute og:image URL (Conflict 4),
 * because link-preview crawlers do not reliably resolve a relative og:image. */
export const DEPLOYED_ORIGIN = "https://gameboy-prime.github.io";
```

**`index.html` tag injection**

`index.html` is a static file today (no template variables beyond Vite's own `%BASE_URL%`), and the og tags need a value only known at build time if the origin ever changes — but `DEPLOYED_ORIGIN` and `BASE_PATH` are both already compile-time constants, so the simplest, dependency-free approach is to write the four tags directly into `index.html` as literal text (using the constant's current value), the same way `%BASE_URL%icons/icon.svg` is already a literal path Vite substitutes. A new unit test (`index-html.test.ts`, alongside `repository-docs.test.ts`'s pattern) reads `index.html` as text and asserts the four tags exist, `og:description` equals the existing `<meta name="description">` content, and `og:image`'s value equals `` `${DEPLOYED_ORIGIN}${BASE_PATH}og-image.png` `` built from the same imported constants — so if either constant ever changes, the test (not a second hand-written literal) catches a drifted `index.html` (Requirement 11.6, 11.7).

**`tools/media/capture.mjs` (new, shared by the two image scripts)**

```js
/**
 * Drives the production preview build with Playwright Chromium and the fake clock, the same
 * way tools/icons/generate-icons.mjs drives a data URL — no new dependency, since
 * @playwright/test is already a devDependency and its Chromium is already installed for
 * tests/e2e. Starts `vite preview` on an ephemeral port (preview.port left unset, so Vite
 * picks one, per Vite's own preview-server behavior), waits for it, and returns a
 * `{ page, close }` pair already past the Welcome screen if `reachCompose` is set.
 */
export async function captureScene({ reachCompose, viewport, theme }) { /* ... */ }
```

This is a small wrapper around `@playwright/test`'s `chromium.launch()` plus `page.clock.install`/`page.goto`/`page.keyboard` calls, reusing the *behaviour* of `tests/e2e/helpers/switch.ts`'s `openApp`/`wake`/`keyLetters` (duplicated as plain functions here, not imported, because `tests/e2e/helpers` is wired into Playwright's test runner via `@playwright/test`'s `test`/`expect` fixtures and importing it from a standalone Node script would pull in that harness unnecessarily — the design accepts this one small duplication, noted with a comment pointing at the source of truth, rather than restructuring the test helpers module to serve two runners).

**`tools/media/cover-image.mjs` (Requirement 10)**

1. Builds the production bundle is assumed already built (the script's header comment says to run `npm run build` first, consistent with `generate-icons.mjs` needing no build step but `check-pwa-build.mjs` needing one — the Build_Log records which).
2. Captures Compose at 1280×800 with a message half-written (`keyLetters` partway through a word, no Speak yet) and a second capture at 390×844 showing a Tour card, both forced to Telegraph (`setTheme`-equivalent class, matching the existing e2e helper's test-only mechanism), both reached with Space keydown/keyup only on the fake clock (Requirement 10.4).
3. Composites both screenshots onto a 1500×1000 `--color-ink` canvas with the "Sounder" wordmark in Fraunces and the tagline, using an offscreen HTML page rendered by the same Chromium instance (an `<img>`-based composition page, mirroring `generate-icons.mjs`'s own `page.setContent` + `page.screenshot` technique) rather than a canvas/image library dependency — this keeps Requirement 10.6's "no new dependency" and reuses the exact rendering approach already proven deterministic for icons.
4. Both screenshots are placed unscaled-content (only CSS `width`/`height` on the `<img>`, no server-side resample that would change pixels) with a rounded border and soft shadow applied as CSS (Requirement 10.8), at least 40px from every edge (Requirement 10.9).
5. Writes `docs/media/cover.png` via `page.screenshot()` clipped to the 1500×1000 composition page.
6. Determinism (Requirement 10.10): run twice, same message, same fixed fake-clock-driven captures — the only non-determinism risk is font loading race, mitigated the same way `screenshots.spec.ts` already does (`await page.evaluate(() => document.fonts.ready)` before the shot).

**`tools/media/og-image.mjs` (Requirement 11)**

Same `capture.mjs` base: one Compose capture at a size scaled to fit 1200×630 with margin, half-written message, Telegraph theme, wordmark and tagline composited the same way, written to `public/og-image.png`, checked for byte size ≤300kB (Requirement 11.3) by the script itself before writing (or a unit test reading the committed file's size — the design puts the check in the script so a bad render fails the `npm run media` command directly rather than silently committing an oversized file).

**`npm run media` (package.json, Decision/Requirement 15.4 note)**

```json
"media": "node tools/media/cover-image.mjs && node tools/media/og-image.mjs"
```

This is the one `package.json` script addition the spec needs; it is not a steering-file edit (steering edits are deferred to a task, per the user's instruction), so it is added directly as part of implementing Requirement 10/11, independent of whether `tech.md`'s Commands table row is added in this session.

**App icon Lamp_Light (Requirement 12)**

```xml
<!-- public/icons/icon.svg -->
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none">
  <defs>
    <radialGradient id="lamp-light" cx="32" cy="32" r="28" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#B8923A" stop-opacity="0.24" />
      <stop offset="100%" stop-color="#B8923A" stop-opacity="0" />
    </radialGradient>
  </defs>
  <rect width="64" height="64" rx="14" fill="#12100E"/>
  <rect width="64" height="64" rx="14" fill="url(#lamp-light)"/>
  <circle cx="20" cy="32" r="6" fill="#B8923A"/>
  <rect x="31" y="27" width="18" height="10" rx="5" fill="#B8923A"/>
</svg>
```

The gradient sits between the background and the dot/dash, so the dot and dash keep their exact size, position and fill (Requirement 12.2) and the opacity cap is literal (`0.24`, i.e. 24%, Requirement 12.1). No text, no animation, no timestamp-producing feature is added, so `generate-icons.mjs --check`'s determinism guarantee (two renders byte-identical) is unaffected (Requirement 12.4) and the existing `--check` flow needs no code change. `tools/check-pwa-build.mjs`'s maskable safe-zone check already measures artwork pixels against `THEME` within a safe-zone circle (Requirement 12.5) — the gradient's outer edge fades to fully transparent well inside the 40%-radius safe zone by construction (`r="28"` on a 64px icon is already less than half the width), so no change to `check-pwa-build.mjs` is needed, only a run to confirm.

**Favicon contrast test (Requirement 12.6, new `tools/icons/favicon-contrast.test.ts`)**

Reuses `decodePng`/`readPngHeader` from `tools/icons/png.mjs` (already imported by `check-pwa-build.mjs`) to decode the committed `favicon-32.png`, sample the dot/dash pixel colour and an adjacent background pixel, and compute the WCAG contrast ratio with a small pure helper (`contrastRatio(rgb1, rgb2)`, new, added to `tools/icons/png.mjs` as a sibling export since that module already owns pixel-level PNG math) asserting ≥3:1 — a single relative-luminance formula, the standard WCAG one, with no existing implementation in the repo to reuse (confirmed by the grep in research notes), so this one small pure function is new but trivial and unit-testable on fixed RGB triples without needing a PNG at all for its own test.

## Data Models

No persisted shape changes anywhere in this spec — Requirement 1 and the glossary name no new store. The only new "model" values are:

- `ComposeSnapshot.lastSpoken: { text: string; id: number } | null` — in-memory only, added to `compose-controller-types.ts`'s existing interface, cleared by a new `clearSpoken()` method on `ComposeController`, never written to `localStorage`.
- The Type_Scale, Radius_Scale, Focus_Ring and Signature_Moment duration tokens in `theme.css` — CSS custom properties, not data in the TypeScript sense.
- `UI_WORDS` — a frozen, three-key object literal, not state.
- The Style_Exceptions array in `style-scan.test.ts` — test fixture data, not shipped.

## Correctness Properties

This feature is overwhelmingly consistency work, text, CSS and build-time image generation — the shapes the workflow's own guidance says PBT does not fit (UI rendering/layout, configuration/style validation, one-shot build scripts). Running the prework pass over every acceptance criterion in `requirements.md` turned up exactly one place where behavior varies meaningfully across a real input space in a way one hundred generated cases would find more than two or three examples: the Ink_Stamp's "newest group only, never replays" rule interacting with the tape's own grouping logic as entries accumulate arbitrarily. Everything else — a fixed duration on a fixed element, a fixed set of screens checked by a fixed set of lint rules, a fixed image at a fixed pixel size, a fixed glow filter on an already-tested layout — is a single example or a direct computation, correctly left to unit and end-to-end tests below rather than forced into a property shape.

### Prework (abbreviated to the criteria that could plausibly vary with input; the full per-criterion walk is in the task-level notes, not repeated here since nearly every criterion resolved to "no" or "example")

- **Req 2.3/2.7 (scan-highlight singularity):** A textual scan over a fixed, finite set of files (every `.css` under `src/ui`). Not a "for all inputs" claim about program behavior; it is a lint over the repository's own current content. Testable: yes — example (a snapshot-style assertion against the current file set, re-run on every CI run, which is what makes it useful, but the *test itself* has no generator).
- **Req 3.12 (no exclamation marks, no title case, no banned words):** The Screen_Set is a fixed, small list of real screens with real (soon-fixed) strings. Varying "all possible strings" is not the system's behavior — the system doesn't generate strings, the implementer writes them once. Testable: yes — example, over the fixed Screen_Set.
- **Req 4.4/4.5 (transition durations ≤150ms):** A fixed set of named CSS rules on fixed elements. No input varies; one press is like every other press for a CSS duration. Testable: yes — example.
- **Req 5.5/5.6 (layout-shift total <0.02):** One specific, representative keying sequence on two fixed viewport sizes. The *property* "no layout shift for any possible sequence of presses" would be a reasonable property in the abstract, but measuring real browser `layout-shift` entries requires the real renderer and real timing, which is exactly the "testing browser/platform behavior, not your code's pure logic" case the workflow excludes from PBT (Decision guide question 2: "external services/platform" → integration test). Testable: yes — integration/example (1–2 representative flows), not property.
- **Req 7.3/7.6 (Ink_Stamp applies to the newest committed group only, never replays on existing letters, and is absent for a rejected sequence):** This is the one place where the underlying pure logic — "given an arbitrary, growing list of tape entries (letters, commands, rejections, spaces, in any order), which single group is 'newest,' and does any previously-rendered group's identity ever change retroactively" — already exists as pure, tested code (`tape-window.ts`'s `visibleTapeGroups`/`groupEntries`) with its own property tests. Whether "newest key" is stable and whether a rejected group is excluded *does* vary meaningfully with the arbitrary sequence of entries, and `tape-window.ts` already has `fc.array` generators for `TapeEntry` sequences in its own `.property.test.ts`. Testable: yes — property, but as an *extension of the existing `tape-window` property suite*, not a new UI property: the claim "the Ink_Stamp targets `groups.at(-1)` and only when it is not rejected" is a one-line, universally-quantified statement about `visibleTapeGroups`'s output shape, provable without rendering React at all.
- **Req 8.8 (at most one slip at a time):** Depends on React's own commit/unmount ordering for a changing `key` prop, a React runtime guarantee, not an invariant of this codebase's own logic. Testable: yes — example (two messages spoken in quick succession, assert one `data-testid="paper-slip"` node).
- **Req 9.7/9.8 (glow keeps tree layout properties passing):** The layout properties already exist and already pass; the design's claim is "I did not touch `tree-layout.ts`," which a diff proves, not a new test. Testable: no (not a new behavior; existing properties re-run unchanged is the evidence).
- **Req 10.10/11.8 (image pixel dimensions exact):** A fixed-size output from a fixed-size composition. Testable: yes — example (decode the PNG header, assert width/height, using existing `decodePng`/`readPngHeader`).

### Reflection: narrowing to one property

Only one property survives the prework as a genuine "for all inputs" claim distinct from existing coverage. It does not duplicate any `tape-window.property.test.ts` property already in the codebase (checked by reading that file's existing property list in the research phase — the existing properties there cover window membership and group boundaries, not "which group is last and whether it is rejected"), so no consolidation or removal is needed; there is exactly one property to add.

*A property is a characteristic or behavior that should hold true across all valid executions of a system — a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: The newest unrejected group is always the one and only stamp target

*For all* finite sequences of tape entries (elements, letters, commands, rejections and spaces, in any order and any count), the last group returned by `visibleTapeGroups` is unique (no earlier group shares its `key`), and the Ink_Stamp predicate (`group.key === groups.at(-1)?.key && group.rejected !== true`) is true for at most one group in the result, which is always the chronologically newest one and never a group with `rejected: true`.

**Validates: Requirements 7.3, 7.4, 7.6**

Implemented as a single fast-check test (minimum 100 runs) beside the existing suite, tagged `Feature: final-polish, Property 1: The newest unrejected group is always the one and only stamp target`, in `src/ui/compose/tape-window.property.test.ts` (extending the existing file rather than creating a new one, since it exercises the same `visibleTapeGroups` function with the same entry generators that file already defines).

## Error Handling

- **Missing or unmeasurable layout metrics.** `useElementWidth`/`useElementHeight` (already used by `MorseTree`, `HoldMeter`, `ConversationLog`'s desktop mode) already fall back to a fixed constant before the first measurement; no new fallback is needed for the Type_Scale/Radius_Scale work since it only changes *which* token a `font-size`/`border-radius` reads, not how sizes are measured.
- **A Signature_Moment interrupted mid-press or mid-alarm.** The Alarm_Overlay's own mounting already makes the screen behind it `inert` (per its header comment); an in-flight Paper_Slip or Ink_Stamp animation is simply unmounted along with the rest of Compose when the Alarm takes over, which is the existing React unmount behavior — no new interrupt handling is written, because there is nothing to clean up (no timer, no subscription) beyond what unmounting the component already does.
- **A spoken message with no conversation log visible (Requirement 8.6).** Handled by the `paper-slip--fade` fallback described under Item 5; if the log element cannot be found by ref, the component degrades to the fade variant rather than throwing or silently doing nothing.
- **`npm run media` run without a built preview.** The scripts check for the preview server's reachability (a `fetch`-free TCP/HTTP check is unavailable without `fetch`, which is barred from `src/` by `offline-guard.mjs` but `tools/` is explicitly exempt from that guard per its own `isGuarded` regex matching only `src/**/*.tsx?`) and print a clear "run `npm run build` first" message on failure, mirroring `generate-icons.mjs`'s `GeneratorError` pattern for a missing Chromium install.
- **A damaged or missing `favicon-32.png` for the contrast test.** `decodePng` already throws a descriptive `png:`-prefixed error for an unsupported or truncated file (seen in the research notes); the new contrast test lets that propagate as a normal test failure, matching how `check-pwa-build.test.ts` already handles decode failures elsewhere.
- **No new runtime error surface.** Every change in this spec is build-time (images, icon, og tags) or CSS/class-name-driven (moments, tokens); none adds a fetch, a timer, a storage write or a camera/microphone use, so the existing Error_State catalogue in `requirements.md`'s glossary (no voices, storage blocked, word list failed, update failed, camera refused, newer stored value) is unchanged and untouched by this design.

## Testing Strategy

### Dual approach

- **The one property test** (`tape-window.property.test.ts`, extended, fast-check, ≥100 runs) covers Property 1.
- **Unit/example tests** cover everything else that is genuinely example-shaped: `style-scan.test.ts` (new) for the scan-highlight singularity and the ≤150ms duration rule; `microcopy-lint.test.ts` (new) for the per-screen string rules; `Tape.test.tsx` (extended) for the Ink_Stamp class placement; a `PaperSlip.test.tsx` (new) for single-slip-at-a-time and the fade fallback; `index-html.test.ts` (new) for the four og/twitter tags and the absolute `og:image` URL; `favicon-contrast.test.ts` (new) for the 3:1 icon contrast; `cover-image.test.ts`/`og-image.test.ts` (new, run after `npm run media`) for exact pixel dimensions via `readPngHeader`; and `theme-tokens.test.ts` (extended, if needed) for any new colour-token discipline the Type/Radius scale work surfaces.
- **End-to-end tests** (`tests/e2e/`, Space-only on the fake clock, per `one-switch.md`): `consistency.spec.ts` (new) for Requirement 2.8/2.9/2.10 (row metrics, eyebrow styling, header position) and Requirement 4.1/4.4/4.7/4.10 (press-feedback timing, reduced-motion animation absence); `performance-shift.spec.ts` (new, `perf` project) for the Layout_Shift_Total; `signature-moments.spec.ts` (new) for Requirement 7.7/8.10/9.9 (stamp/slip/glow absence under Reduced_Motion, glow presence/absence per theme); axe runs extended across the full Screen_Set in all three themes at rest (Requirement 16.4) and with a moment mid-flight (Requirement 16.5), reusing the existing `@axe-core/playwright` wiring already in `compose-design.spec.ts` and friends.

### Property test configuration

Library: fast-check (already a devDependency, already used in `tape-window.property.test.ts`). The one new property runs at the existing file's configured iteration count (already ≥100, matching `tech.md`'s rule); it is tagged `Feature: final-polish, Property 1: The newest unrejected group is always the one and only stamp target` and lives beside the function it tests, not in a new file.

### Visual review loop (Requirement 13)

Two rounds, using the Playwright MCP server against the real running app (no mock), one after item 1 (consistency) and one after item 5 (signature moments, each moment paused at its half-duration point by pausing the app's own fake clock mid-animation — not Playwright's `animations: "disabled"`, which fast-forwards rather than pausing, per the Context7 finding above). Each round inspects the Screen_Set at the Check_Sizes one image at a time, checks every image at 360×640 for overflow, and critiques against `design-language.md`'s existing rules (one focal point, consistent spacing, aligned edges, nothing cramped or empty, reads as the same instrument as Compose). A defect triggers one fix-and-repeat cycle; a defect still present after the repeat is recorded in the Build_Log with its reason and a proposed next step, and reported in the final message, per Requirement 13.5–13.6.

### Screenshot and README updates (Requirement 15)

`tests/e2e/screenshots.spec.ts` gains one `shot("phrases")` call reachable via the existing `openFromMore`-style navigation helper (Phrases is reached from Compose's menu, not "More"; the exact existing navigation call is reused) and `tests/e2e/screenshots-settings-learn.spec.ts` or a new small screenshot spec gains one `shot("alarm")` call (keying SOS, per the existing alarm end-to-end test's own trigger method) — both additive `shot(...)` calls in the existing per-size loop, so the three Check_Sizes (plus 360×640) automatically produce matched filenames with no new spec file needed. The README's screenshot tables gain two rows (Phrases, Alarm) and the existing rows' images are regenerated once at the end of all six items via `npm run screenshots`, per the existing command's own purpose.

### Build log and quality gate (Requirements 14, 16)

Every numbered task group ends with a green `npm run check` (Requirement 16.1); the finished spec ends with `npm run check` including knip and `npm run test:e2e` with no more skips than the first-impressions baseline (295 passed, 42 skipped, 0 failed), recorded beside the new counts in the Build_Log and the final message (Requirement 14.7, 16.2, 16.3, 16.10). No existing test is weakened or deleted to make a new check pass (Requirement 16.9) — every "existing assertion changes" case in this design (the four focus-ring offsets staying numerically identical, the Action_Menu row metrics converging toward the Scan_List's existing numbers rather than the reverse, the hint-line wording staying semantically the same per screen) is written specifically so that the *values* existing tests check do not move, only *where* those values are declared in the CSS moves.
