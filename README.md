# Sounder

![Sounder on a laptop with a message half written, and the first tour card on a phone, beside the tagline "Morse code, brought back as a voice"](docs/media/cover.png)

A free web app that turns Morse code keyed with one switch into text and speech, for people who cannot speak or type.

**Live:** <https://gameboy-prime.github.io/sounder/>

Sounder is a Kiroween 2026 entry in the **Resurrection** category. Morse code was retired from maritime service in 1999. Sounder brings it back for the one job nothing has replaced it at: writing with one switch. The name comes from the telegraph sounder, the part of the instrument that turned code into sound.

## Who it is for

| Person | Role |
|---|---|
| **Operator** | A person with a severe motor or speech impairment (ALS, cerebral palsy, locked-in syndrome, a tracheostomy, recovery after a stroke or surgery) who has one reliable movement. |
| **Partner** | The family member, nurse or friend who reads the screen from a metre or two away and hears the spoken message. |
| **Helper** | Whoever sets the device up once. There is nothing to install beyond opening the link, and no account. |

Dedicated communication devices are expensive and slow to obtain. Sounder runs in a current browser (Chrome, Edge, Safari or Firefox) on a phone, tablet or computer the family already owns. The switch can be a key on a keyboard, a tap on the screen, or a button on a gamepad or an adaptive controller that presents itself as one (most USB switch interfaces do). Nothing the operator writes leaves the device.

## Screenshots

| | Phone 360 × 640 | Phone 390 × 844 | Desktop 1280 × 800 |
|---|---|---|---|
| Compose, empty | ![Compose empty at 360 by 640](docs/screenshots/compose-empty-360x640.png) | ![Compose empty at 390 by 844](docs/screenshots/compose-empty-390x844.png) | ![Compose empty at 1280 by 800](docs/screenshots/compose-empty-1280x800.png) |
| Mid-letter, switch held | ![Mid-letter at 360 by 640](docs/screenshots/compose-mid-letter-360x640.png) | ![Mid-letter at 390 by 844](docs/screenshots/compose-mid-letter-390x844.png) | ![Mid-letter at 1280 by 800](docs/screenshots/compose-mid-letter-1280x800.png) |
| Message and log | ![Message and log at 360 by 640](docs/screenshots/compose-message-and-log-360x640.png) | ![Message and log at 390 by 844](docs/screenshots/compose-message-and-log-390x844.png) | ![Message and log at 1280 by 800](docs/screenshots/compose-message-and-log-1280x800.png) |
| Menu open | ![Menu open at 360 by 640](docs/screenshots/compose-menu-open-360x640.png) | ![Menu open at 390 by 844](docs/screenshots/compose-menu-open-390x844.png) | ![Menu open at 1280 by 800](docs/screenshots/compose-menu-open-1280x800.png) |
| Phrases | ![Phrases at 360 by 640](docs/screenshots/phrases-360x640.png) | ![Phrases at 390 by 844](docs/screenshots/phrases-390x844.png) | ![Phrases at 1280 by 800](docs/screenshots/phrases-1280x800.png) |
| Alarm | ![Alarm at 360 by 640](docs/screenshots/alarm-360x640.png) | ![Alarm at 390 by 844](docs/screenshots/alarm-390x844.png) | ![Alarm at 1280 by 800](docs/screenshots/alarm-1280x800.png) |

Compose, with its suggestion strip, in the Telegraph theme. Regenerate every screenshot with `npm run screenshots`, which drives the app with Space keydown and keyup only.

The first minute, in the Telegraph theme. The High contrast and Paper versions are in `docs/screenshots/` (`<state>-<theme>-<size>.png`).

| | Phone 360 × 640 | Phone 390 × 844 | Desktop 1280 × 800 |
|---|---|---|---|
| Welcome, with the demonstration | ![Welcome at 360 by 640](docs/screenshots/welcome-telegraph-360x640.png) | ![Welcome at 390 by 844](docs/screenshots/welcome-telegraph-390x844.png) | ![Welcome at 1280 by 800](docs/screenshots/welcome-telegraph-1280x800.png) |
| Tour, card 1 | ![Tour card 1 at 360 by 640](docs/screenshots/tour-1-telegraph-360x640.png) | ![Tour card 1 at 390 by 844](docs/screenshots/tour-1-telegraph-390x844.png) | ![Tour card 1 at 1280 by 800](docs/screenshots/tour-1-telegraph-1280x800.png) |
| Tour, card 2 | ![Tour card 2 at 360 by 640](docs/screenshots/tour-2-telegraph-360x640.png) | ![Tour card 2 at 390 by 844](docs/screenshots/tour-2-telegraph-390x844.png) | ![Tour card 2 at 1280 by 800](docs/screenshots/tour-2-telegraph-1280x800.png) |
| Tour, card 3 | ![Tour card 3 at 360 by 640](docs/screenshots/tour-3-telegraph-360x640.png) | ![Tour card 3 at 390 by 844](docs/screenshots/tour-3-telegraph-390x844.png) | ![Tour card 3 at 1280 by 800](docs/screenshots/tour-3-telegraph-1280x800.png) |
| Tour, card 4 | ![Tour card 4 at 360 by 640](docs/screenshots/tour-4-telegraph-360x640.png) | ![Tour card 4 at 390 by 844](docs/screenshots/tour-4-telegraph-390x844.png) | ![Tour card 4 at 1280 by 800](docs/screenshots/tour-4-telegraph-1280x800.png) |
| Welcome choices | ![Welcome choices at 360 by 640](docs/screenshots/welcome-choices-telegraph-360x640.png) | ![Welcome choices at 390 by 844](docs/screenshots/welcome-choices-telegraph-390x844.png) | ![Welcome choices at 1280 by 800](docs/screenshots/welcome-choices-telegraph-1280x800.png) |
| Compose with its first hint | ![Compose hint at 360 by 640](docs/screenshots/compose-hint-telegraph-360x640.png) | ![Compose hint at 390 by 844](docs/screenshots/compose-hint-telegraph-390x844.png) | ![Compose hint at 1280 by 800](docs/screenshots/compose-hint-telegraph-1280x800.png) |

Settings, About and Learn, in the Telegraph theme at 360 × 640. The same states in the High contrast and Paper themes, and at 390 × 844 and 1280 × 800, are in `docs/screenshots/` (`<state>-<theme>-<size>.png`).

| Settings | Timing | Number editor | Theme swatches |
|---|---|---|---|
| ![Settings groups](docs/screenshots/settings-groups-telegraph-360x640.png) | ![Timing group](docs/screenshots/settings-timing-telegraph-360x640.png) | ![Unit on its ruler](docs/screenshots/settings-unit-editor-telegraph-360x640.png) | ![Theme options with swatches](docs/screenshots/settings-theme-options-telegraph-360x640.png) |

| About | A lesson | Lessons, one stamped |
|---|---|---|
| ![About Sounder](docs/screenshots/about-telegraph-360x640.png) | ![Lesson 1](docs/screenshots/learn-lesson-telegraph-360x640.png) | ![Lesson list with a stamp](docs/screenshots/learn-lessons-stamp-telegraph-360x640.png) |

Screenshots still to add:

- *[Placeholder] Quick phrases screen*
- *[Placeholder] Alarm overlay ("Help needed")*
- *[Placeholder] The "Ready offline" note*
- *[Placeholder] "Update ready" in the action menu*

## The first minute

1. Open <https://gameboy-prime.github.io/sounder/>. The Welcome screen says: "The key fell silent in 1999." Beside it, a small demonstration plays on a loop: the key is tapped four times and the tape inks four dots and H, a pause, two taps for I, and Sounder says "Hi". Below it, one line says exactly what to press, and the brass key's label says the same words: "Press the space bar, or click the brass key" with a keyboard (it names your own key if you changed it in Settings), and "Touch the brass key" on a phone or tablet without one. Only your switch key, a pointer press on the brass key, a touch, a game controller button or an accessibility switch begins; any other key does nothing, and if you press Enter or a letter the line says so (see below). Under reduced motion the demonstration is one still picture.
2. Press the switch once (Space, a tap anywhere on the screen, or a gamepad button). That first press is not keyed, and it stops the demonstration. When it ends, a new device sees **How Sounder works**, a tour of four cards: one switch and a whole voice; tap for a dot and hold for a dash, with the hold meter and the Morse tree; pause and the letter appears, with a suggestion for the rest of the word; hold longer for the menu. Each card has a small picture of the real key, meter, tree, tape or menu. A tap moves to the next card, a hold skips to the choices and a long hold goes back.
3. After the last card, or a hold, four cards offer **Try it: a one-minute guide** (the guided first minute), **Start talking** (Compose), **Show the tour again** and Back. Tap moves between them; hold chooses. Sounder remembers a guide or Start talking choice, so the next time the first press opens Compose directly. "How it works" in the menu's More list plays the tour again at any time and returns to the same message.
4. In Compose, the empty message line says "Press the space bar once for E" ("Touch the key once for E" on a touch device, "Press your switch once for E" for a game controller or switch). Press once (a short press) and wait: the letter pause ring drains and E appears in the message. During the first session a short hint under the status line names the next step (your first letter, a word, suggestions, Phrases, and speaking). A hint shows until you do what it teaches, is read aloud once, and never covers anything. Each hint is shown at most once; the first spoken message ends the first three.
5. Watch the Morse tree. A tap goes left (dot), a hold goes right (dash), and the next two letters are always lit, so you never need to memorise the code before saying something. The hold meter under the tape shows a press growing from dot to dash to menu while the switch is down.
6. To speak, hold until the meter reaches Menu to open the action menu, tap until "Speak" is highlighted, then hold. The message is spoken and moves to the conversation log.

The first time the app has been cached for offline use, a small "Ready offline" note appears at the top. It does not take focus or the switch; your next press works as normal, and its release hides the note.

## Features

### Available

- **First minute** (`src/ui/shared/WelcomeScreen.tsx`, `welcome-controller.ts`, `demo-timeline.ts`; `src/ui/tour/`; `src/ui/shared/WelcomeChoices.tsx`; `src/ui/compose/hint-sequence.ts`, `compose-hints.ts`; `src/state/hint-store.ts`). The Welcome demonstration, the four-card tour ("How it works", also in the More list), the Welcome choices and the first-session hints in Compose, described above. The tour and the demonstration are pure timelines drawn with the real tape, message line, tree, meter, key and menu; they ask for no frames once they rest on their last picture.
- **Keying** (`src/engine/keyer.ts`, `classifier.ts`). One-switch mode: a short press is a dot, a longer press is a dash, a long hold opens the menu. Two-switch mode (one switch for dots, one for dashes) is chosen in Settings, Input.
- **Switch sources** (`src/input/`). Keyboard (`keyboard-source.ts`), pointer, meaning mouse, touch and pen (`pointer-source.ts`), and gamepad (`gamepad-source.ts`), merged into one stream of down and up events by `hub.ts`. Key auto-repeat is ignored; window blur, tab hide and pointer cancel count as a release so a press cannot get stuck; presses shorter than the minimum press (30 ms) are ignored as bounce or tremor.
- **Adaptive timing** (`src/engine/adaptive.ts`, `effective-timing.ts`). The dot/dash threshold follows the operator's recent presses, separately for each switch source. The long hold, letter pause and word pause may lengthen for a slower operator but are never shorter than configured (Farnsworth spacing).
- **Live Morse tree, paper tape, hold meter and brass key** (`src/ui/compose/`, `src/ui/shared/`). The tree lights the current path; the tape records each dot and dash with the decoded letter beneath, and strikes through a sequence that matches nothing; the key fills at least a third of a phone screen and shows the active switch source. On every switch screen the key says how to press it on the device in use ("Space bar or click" with a keyboard, "Touch" on a touch device, nothing extra for a game controller or a switch) above a one-line gesture reminder ("Tap: dot · Hold: dash · Hold longer: menu"), and the chip at its corner names the control ("Space bar").
- **Signature moments** (`src/ui/shared/signature-moments.css`, `src/ui/compose/PaperSlip.tsx`, `Tape.tsx`, `MorseTree.tsx`). Three short moments that confirm what the text already says: an ink stamp as a printed letter settles onto the tape (150 ms), a paper slip that lifts a spoken message from the message line towards the log (300 ms), and a soft lamp glow behind the lit path of the tree (150 ms). They take no press and cover no control. With reduced motion none is drawn, and the glow is absent in High contrast.
- **Message and conversation log** (`src/compose/composer.ts`, `session.ts`). Large type, sentence case as you key, and the pronoun I always a capital. The message and log survive moving between screens.
- **Speech** (`src/speech/speaker.ts`). The browser's built-in speech synthesis. If no voice is available, Compose says so on screen.
- **Sound** (`src/speech/sound-service.ts`). A sine sidetone while the switch is down (Tone, the default), click and clack (Sounder), or Off, with quiet cues for a committed letter, a rejected sequence, the menu opening and an item chosen. Synthesised with the Web Audio API; there are no audio files.
- **Suggestions** (`src/compose/suggest/`, `src/ui/compose/suggestion-service.ts`). Up to three completions of the word being keyed, ranked by a bundled list of 9,964 English words and lifted by the words the operator has spoken; next-word suggestions after a space, from the operator's own word pairs. The word list loads as a separate chunk after Compose first shows.
- **Shorthand** (`src/data/shorthand.ts`). Telegraph-style abbreviations expand when accepted: `pls` please, `ty` thank you, `u` you, `ur` your, `wtr` water, `msg` message, `tmrw` tomorrow, `abt` about, `ok` okay, `rn` right now. Shorthand is never expanded automatically.
- **Learned words** (`src/compose/vocabulary.ts`, `src/state/vocabulary-store.ts`). Words and word pairs are learned only from spoken messages. The rules for learning live in `src/compose`; the store in `src/state` saves them and keeps data written by a newer version untouched. "Clear learned words" in the menu forgets them after a confirmation.
- **Quick phrases** (`src/ui/phrases/`, `src/state/phrases*.ts`). Yes, No, Thank you, I need help, I am in pain, I am thirsty, I need the bathroom, Please wait and I love you, then "Add current message" (only when there is something to add), "Edit phrases" (Move up, which is left out for the first phrase, Delete, Restore defaults) and "Back".
- **Alarm** (`src/engine/alarm-machine.ts`, `src/speech/alarm-sound.ts`, `src/ui/alarm/`). Keying SOS (`...---...`) or choosing Alarm in the menu shows a full-screen "Help needed" overlay over any screen, sounds a loud, slow two-tone alarm and speaks "I need help" once. Taps and holds do not stop it; a long hold does, as soon as the press reaches the long hold. A carer can also press the "Stop alarm" button.
- **Offline and installable** (`vite.config.ts`, `src/app/pwa-*.ts`). A web manifest and a service worker that precaches the app shell, the fonts, the word list and all data, so after the first load Sounder works with no connection. It can be installed to the home screen from the browser's menu.
- **Updates on the operator's terms** (`src/app/pwa-status.ts`, `src/ui/compose/menu-registry.ts`). When a new version has been downloaded, it is announced once ("Update ready in the menu") and "Update ready" appears in the action menu between Alarm and Close. Nothing reloads by itself. Choosing it asks first, with Cancel highlighted; "Update now" reloads once into the new version and keeps the message and conversation log.
- **Settings** (`src/ui/settings/`, `src/state/settings*.ts`). From Compose: long hold, tap to More, hold, then hold on Settings. Six groups, each a scan list ending with Back; every row shows its label on the left and its current value on the right.
  - *Input*: Keyboard, Screen key and Game controller on or off; One switch or Two switches; the switch key (or the dot and dash keys). A change that could lose the switch takes effect only after you prove the new setup works: a hold from a switch that stays on, a hold on the new key, or a tap on the dot key then a hold on the dash key. A long hold on your current switch cancels. The switch you are using cannot turn itself off, and Tab, Escape and Enter cannot be switch keys (Enter is kept for the carer's Stop alarm button).
  - *Timing*: unit (words per minute and ms), long hold, letter pause, word pause (or Off), minimum press, adaptive timing on or off, and Reset learned timing. A change to the unit, long hold or minimum press, and a reset, is followed by "Keep new timing" or "Undo", read with the new timing; a long hold undoes it. No minimum press is offered that would leave no possible tap.
  - *Voice*: voice, rate, pitch, and Test voice ("This is how I sound.", not added to the log).
  - *Sound*: Tone, Sounder or Off (highlighting one plays a sample), volume, and Vibration where the device can vibrate: a 10 ms pulse on each press and 30 ms on each committed letter, never more than three a second and never while the alarm shows.
  - *Display*: theme (Telegraph, High contrast, Paper, each with a swatch of its colours), text size from 100 to 200 percent with a live sample line, and reduced motion (Follow system, On, Off). Until you choose a theme, Sounder follows the system's contrast and colour scheme.
  - *Data*: Clear conversation log, Clear learned words and Reset everything, each asking first with Cancel highlighted. Reset everything keeps your switch and timing settings.

  Numbers are changed in a number editor: tap steps the value up and wraps at the end of its range, hold confirms, long hold cancels. It shows the value in large type, its range in words, and a ruler with a brass marker; timing values also show where the hold meter's zones would fall.
- **About** (`src/ui/about/`). From More, About. The story in three lines, a timeline (1844, 1999, today), the medical disclaimer, the privacy promise, the licence and credits from `NOTICE.md`, and the version. Each tap brings the next section into view; a hold or a long hold returns to Compose.
- **Learn** (`src/ui/learn/`, `src/engine/lesson-engine.ts`, `src/data/lessons.ts`). From More, Learn, or "Try it: a one-minute guide" on the welcome choices.
  - *First minute*: make a dot, make a dash (the hold meter shows when the press becomes a dash), key E, key T, then H and I, and Sounder says "Hi". Each step shows one instruction in large type, the letter very large with its code drawn as circles and bars, and the Morse tree with the path to it lit. A wrong letter just says which letter it was and lights the right path again. At the end: Start talking, Lessons or Close.
  - *Lessons*: six lessons introduce letters by frequency (E T; A O I N; S H R D; L U C M; W F G Y P B; V K J X Q Z). Each asks for its letters once, then two practice words (lesson 1's second item is the letter pair "et", because E and T make only one real word). Progress is saved: a long hold leaves and keeps your place, and a finished lesson gets a small "Done" stamp on its card. There are no timers and no scores, and keying SOS still raises the alarm.

### Planned, not available yet

- **Blink switch.** A deliberate blink seen by the camera as the switch. Only the source name `blink` and its minimum press (250 ms) are reserved in the code; there is no camera source, so blink input does not work today.
- **Sentence expansion**, turning a string of shorthand into a full sentence.

### Privacy and storage

There are no accounts, no analytics and no requests to any other website. Everything is stored in this browser under keys that start with `sounder:v1:`:

| Key | Storage | Holds |
|---|---|---|
| `sounder:v1:compose-settings` | localStorage | Every setting (version 2; a version 1 value is migrated) |
| `sounder:v1:vocabulary` | localStorage | Learned words, word pairs and the operator's shorthand |
| `sounder:v1:phrases` | localStorage | The quick phrases |
| `sounder:v1:welcome` | localStorage | Whether Start talking or the one-minute guide was chosen |
| `sounder:v1:hints` | localStorage | Which first-session hints are done; nothing stored reads as all done |
| `sounder:v1:learn` | localStorage | Finished lessons and the place in the lesson in progress |
| `sounder:v1:offline-ready-seen` | localStorage | Whether the "Ready offline" note has been shown |
| `sounder:v1:carry-over` | sessionStorage | The message and log, for the one reload that applies an update; deleted when read |

## Controls

Every feature works with one switch that reports only down and up. There are three gestures:

| Gesture | In Compose | In menus and lists |
|---|---|---|
| **Tap** (short press) | Dot | Move to the next item (wraps) |
| **Hold** (longer press) | Dash | Choose the highlighted item |
| **Long hold** | Open the action menu | Go back or close |

Default timing, from `src/engine/config.ts`, all adjustable in Settings, Timing: unit 240 ms (5 words per minute); a press longer than 2 units (480 ms) is a dash; a long hold is 7 units (1,680 ms); the letter pause is 4 units (960 ms); the word pause is 9 units (2,160 ms); presses under 30 ms are ignored.

| Switch | One switch | Two switches (Settings, Input, Keying) |
|---|---|---|
| Keyboard | Space (changeable in Settings) | F for dots, J for dashes (changeable) |
| Pointer | The on-screen brass key (any tap on Welcome) | — |
| Gamepad | Any button | Button A (0) for dots, B (1) for dashes |

Every other key does nothing. When a keyboard user presses a printable key, Enter or Backspace that Sounder does not listen to, the status line says, once and without a pop-up, "Sounder listens to the space bar only. Press it, or click the brass key." (it names your configured key) and clears at the next real press. Tab, Shift-Tab, modifier keys, function keys, Escape and shortcuts held with Ctrl, Alt or Meta never trigger it, so a helper can still move focus. The line never counts as a press, never delays one and never keys anything.

**Action menu**, opened with a long hold in Compose, in this order: up to three suggestions, Space, Delete, Speak, Phrases, Clear message, Clear learned words, More (Settings, Learn, About, Back), Alarm, Update ready (only while an update waits), Close. Clear message and Clear learned words ask first, with Cancel highlighted.

**Command codes** for experienced operators, shown as hints in the menu: `..--` space, `.-.-` delete the last character, `---.` delete the last word, `.-.-.` speak, `...---...` alarm (SOS as one unbroken sequence).

**Quick phrases**: from Compose, long hold, tap to Phrases, hold. Tap moves, hold speaks the highlighted phrase, long hold goes back one level, or to Compose from the top list.

## Running locally

Prerequisites: Node.js 24 or 26 (`package.json` `engines` is `^24 || ^26`; the workflows read it with `node-version-file`, which picks the newest 26.x LTS) and npm.

```bash
npm install
npm run dev
```

Then open <http://localhost:5173/sounder/>. The app is served under `/sounder/` locally too, as on GitHub Pages.

| Command | Purpose |
|---|---|
| `npm run dev` | Start the dev server at `http://localhost:5173/sounder/` |
| `npm run build` | Type-check, build to `dist/`, then check the bundle budget (initial JavaScript under 200 kB gzipped, the word list in its own precached chunk; `tools/check-bundle-budget.mjs`) |
| `npm run preview` | Serve the production build at `http://localhost:4173/sounder/` |
| `npm run check:build` | `npm run build`, then check the manifest, icons, precache and URLs in `dist/` (`tools/check-pwa-build.mjs`) |
| `npm run icons` | Regenerate the PNG icons in `public/icons/` from `public/icons/icon.svg` with Playwright's Chromium (`tools/icons/generate-icons.mjs`) |
| `npm run icons:check` | Render the icons twice and check both renders match each other and the committed files |
| `npm run media` | After `npm run build`, rebuild `docs/media/cover.png` (1500 × 1000) and `public/og-image.png` (1200 × 630, the link-preview image named in `index.html`) from real screenshots of the production build (`tools/media/`) |
| `npm run data:word-list` | Check `src/data/word-list.ts` and `src/data/blocklist.ts` against the pinned upstream sources (needs network; see `tools/word-list/README.md`) |

### Deploying

`.github/workflows/deploy.yml` runs on every push to `main` and on manual dispatch: `npm ci`, `npm run check`, `npm run check:build`, then it uploads `dist/` and deploys it to GitHub Pages with the official `configure-pages`, `upload-pages-artifact` and `deploy-pages` actions. The build job can only read the repository; only the deploy job may write to Pages. If any step fails, the site already live stays as it is.

One-time setup: in the repository, Settings > Pages > Build and deployment > Source: **GitHub Actions**.

## Testing

| Command | What it runs |
|---|---|
| `npm run test` | Vitest: the `unit` project (unit and property tests), then the `perf` project (the suggestion timing test, alone) |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run check` | Typecheck, lint, `npm run format:check`, `npm run test` and `knip` (no unused file, export, type or dependency; configured in `knip.json`). Run before every commit |
| `npm run format` | Prettier over the repository at width 100 (Markdown and the workflow files are left as written) |
| `npm run format:check` | Fail when a file is not Prettier-formatted |
| `npm run test:e2e` | Playwright: the switch flows on the dev server (Desktop Chrome and Pixel 5), plus the offline, deploy-path, "Ready offline" and update tests and the performance test on the production preview |
| `npm run test:e2e:preview` | The same, with the switch flows also on the production preview (service workers blocked there) |
| `npm run screenshots` | Regenerate `docs/screenshots/` |

End-to-end tests need the Playwright browsers: `npx playwright install --with-deps`.

- **Property-based tests.** 67 `*.property.test.ts` files (fast-check) sit next to the code in `src/` and `tools/`. The Morse engine invariants (round trip, no collisions, timing tolerance, adaptive convergence and bounds, totality, one press one meaning, two-switch equivalence, single space, scan wrap, pause floor) are in `src/engine/`, with the lesson engine's (it advances exactly on the target letter and always has a way back). Settings migration, value stepping and safe timing, the vibration rate limit, and lesson progress have their own.
- **Switch-only end-to-end tests.** Every flow in `tests/e2e/` is driven with Space keydown and keyup only, with Playwright's fake clock and a fake `speechSynthesis`. `offline.spec.ts` loads the production build, goes offline, reloads and keys a letter; `update.spec.ts` serves a second build and applies it from the menu; `settings-theme.spec.ts` chooses High contrast and reloads; `learn-guide.spec.ts` completes the first minute and hears "Hi"; `about.spec.ts` opens About; `first-run.spec.ts` and `tour-navigation.spec.ts` take a new visitor through the tour; `phone-layout.spec.ts` checks at 390 by 844 and 360 by 640 that on every first-minute screen, Settings, a lesson and About the content never overlaps the controls or the header and no text is cut off. The tests emulate a dark-preferring device, so the first-run theme is Telegraph.
- **Accessibility.** `@axe-core/playwright` checks Welcome, Compose, the menu, Phrases, a confirmation and the Alarm with colour contrast on; Compose, Phrases, the Edit list, a confirmation, the Alarm, Welcome choices, Settings, the Display group, About and a lesson are also checked in the High contrast and Paper themes.
- **Timing test.** `src/compose/suggest/suggest.perf.test.ts` asserts the median and 99th percentile of about 3,000 suggestion lookups after a warm-up, running on its own, so it is stable on a shared two-core CI runner. The comment at the top of the file explains why. `.github/workflows/perf-soak.yml` runs `npm run check` 20 times on GitHub's runner to confirm it.

## Project structure

```
.github/workflows/  deploy.yml (GitHub Pages) and perf-soak.yml (20 runs of npm run check)
.kiro/              Steering, specs, hooks, the switch-auditor and code-reviewer agents, and MCP settings
public/icons/       icon.svg and the PNG icons generated from it
public/og-image.png The link-preview image (not precached; made by npm run media)
src/
  engine/           Morse codec, press classifier, adaptive and effective timing, keyer, scan, alarm state machine, lesson engine
  input/            Keyboard, pointer and gamepad sources, the hub that merges them, and haptics
  compose/          Message composer, session (message, log, timing and the keyer step across screens), vocabulary rules
    suggest/        Suggestion logic: tokens, word index, ranking, shorthand, learning
  speech/           Speech synthesis, sidetone and cues, alarm sound
  state/            Persisted stores over one guarded storage: settings, vocabulary, phrases, welcome choice, the first-session hints, lesson progress, the "Ready offline" flag
  data/             Word list (lazy chunk), blocklist, shorthand, default phrases, lessons
  ui/
    about/          About screen and timeline
    alarm/          Alarm overlay, stop meter and alarm controller
    compose/        Compose screen: tree, tape, message, log, suggestions, action menu; the controller connects the menu navigator, suggestion tracker and menu actions
    learn/          Lesson list, the first minute and lessons: navigator, views, controller and screen
    phrases/        Quick phrases screen, navigator and controller
    settings/       Settings screen: groups and rows, number editor, switch and timing checks, navigator, checks, timing guard and controller
    shared/         Welcome and its choices, demonstration timeline, header, brass key, hold meter, scan list, switch screen frame, live region, "Ready offline" note, screen hub, shared press handling, emitter and announcer, test fakes
    theme.css       Design tokens
    tour/           How Sounder works: the four-card tour, its navigator, connector and illustrations
  app/              App shell, screen switching, services, settings applied to them, PWA registration and status, carry-over
tests/e2e/          Playwright tests, switch-only
tools/
  check-bundle-budget.mjs, check-pwa-build.mjs, pwa-constants.mjs   Build checks and shared PWA constants
  icons/            Icon generator and PNG reader
  media/            Cover image and link-preview image scripts (npm run media)
  hooks/            Scripts run by Kiro hooks (offline-guard, write-guard)
  word-list/        Word-list and blocklist generator and checker
docs/               Build log, code review, screenshots and media (the cover image)
```

Dependencies point one way: `engine ← input ← compose ← ui ← app`, with `speech` and `state` beside them. The engine imports nothing from React, the DOM or any other folder, `state` never imports `compose`, and `ui` never imports `app`. `src/compose/layering.test.ts` checks these rules for the compose, state, speech, data, alarm and phrases code, and that no controller calls the keyer, classifier or scan reducer directly.

## How Kiro built Sounder

Sounder was built with the Kiro CLI (`kiro-cli chat`) in headless sessions. For each feature, the spec (requirements in EARS form, a design and a task list) was written in spec mode, then implemented in the same session in default mode. The record of every task, with what changed and what went wrong, is in [docs/build-log.md](docs/build-log.md).

**Specs** (`.kiro/specs/`): `morse-engine`, `switch-input`, `compose-screen`, `compose-design-pass`, `suggestions-and-shorthand`, `phrases-and-alarm`, `offline-and-deploy`, `settings-and-learn` and `first-impressions`. Each has `requirements.md`, `design.md` and `tasks.md`.

**Steering** (`.kiro/steering/`), included in every session: `product.md` (who it is for and the principles), `one-switch.md` (the three gestures and what a feature may never require), `morse-engine.md` (code table, timing and the invariants to prove), `design-language.md` (colour, type, the four signature elements), `tech.md` (stack, hard constraints, testing rules) and `structure.md` (folders, layering, naming).

**Hooks** (`.kiro/hooks/`):

| Hook | Trigger | What it does |
|---|---|---|
| `write-guard` | Before a shell command | Blocks shell redirection, `tee`, `sed -i` and heredocs into `src/`, `tests/` or `tools/`, so files are written with Kiro's file tools and the file hooks run (`tools/hooks/write-guard.mjs`) |
| `offline-guard` | After a file under `src/` is saved | Fails on `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `sendBeacon` or an `http(s)` import (`tools/hooks/offline-guard.mjs`) |
| `engine-guard` | After a file in `src/engine`, `src/input` or `src/compose` is saved | Runs the related Vitest tests and sends failures, including fast-check counter-examples, back to the agent |
| `format-on-save` | After a `.ts`, `.tsx`, `.css` or `.mjs` file under `src/`, `tests/` or `tools/` is saved | Runs `prettier --write` on that one file |
| `one-switch-review` | After a new component is created under `src/ui/` | Asks the agent to review it against `one-switch.md` and fix what fails |
| `build-log` | After a spec task finishes | Asks the agent to append one row to `docs/build-log.md` |
| `check-on-stop` | When the agent ends its turn | Runs `npm run check` and sends any failure back |

**Custom agents** (`.kiro/agents/`):

- `switch-auditor` uses the running app the way a one-switch operator would, with only Space down and up through the Playwright MCP server, and reports findings against `one-switch.md` without editing files.
- `code-reviewer` reads `src`, `tests`, `tools` and the configuration against the Code style section of `tech.md`, the layering in `structure.md` and `one-switch.md`, runs `npm run check` and `npx knip`, and reports findings ordered by impact. It has no write tool, and its permissions deny file writes and shell commands that change files or git state. Its first report, `docs/reviews/2026-12-03-code-review.md`, was resolved by the `code-health` spec in `.kiro/specs/code-health`; the Resolution section at the end of the report says what changed.

**MCP servers** (`.kiro/settings/mcp.json`): `context7`, used to read current library documentation before calling an API (vite-plugin-pwa, Vitest, Playwright and the Kiro agent format), and `playwright`, used by the switch-auditor agent to drive a browser and for the screenshot review of the settings-and-learn screens.

**Property-based testing.** `tech.md` asks for property tests next to every engine module and treats a failing property as a finding. Two examples from the build log:

- `morse-engine` task 7: the adaptive convergence property found that a starting unit of 561 ms against a 60 ms dot needed 13 presses, not 12, before the threshold sat between dots and dashes.
- `morse-engine` task 20.3: the two-switch equivalence property found that "?)" at a 60 ms unit decoded as "?NTT"; the shrunk input is kept as a regression test.

## Medical disclaimer

Sounder is not a medical device. It is a communication aid. It has not been evaluated or approved by any regulatory authority.

## Licence

MIT. See [LICENSE](LICENSE). Third-party fonts and data files, with their sources and licences, are listed in [NOTICE.md](NOTICE.md).
