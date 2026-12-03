# Sounder

A free web app that turns Morse code keyed with one switch into text and speech, for people who cannot speak or type.

**Live:** <https://gameboy-prime.github.io/sounder/>

Sounder is a Kiroween 2026 entry in the **Resurrection** category. Morse code was retired from maritime service in 1999. Sounder brings it back for the one job nothing has replaced it at: writing with one button. The name comes from the telegraph sounder, the part of the instrument that turned code into sound.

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
| Welcome | ![Welcome at 360 by 640](docs/screenshots/welcome-360x640.png) | ![Welcome at 390 by 844](docs/screenshots/welcome-390x844.png) | ![Welcome at 1280 by 800](docs/screenshots/welcome-1280x800.png) |
| Compose, empty | ![Compose empty at 360 by 640](docs/screenshots/compose-empty-360x640.png) | ![Compose empty at 390 by 844](docs/screenshots/compose-empty-390x844.png) | ![Compose empty at 1280 by 800](docs/screenshots/compose-empty-1280x800.png) |
| Mid-letter, switch held | ![Mid-letter at 360 by 640](docs/screenshots/compose-mid-letter-360x640.png) | ![Mid-letter at 390 by 844](docs/screenshots/compose-mid-letter-390x844.png) | ![Mid-letter at 1280 by 800](docs/screenshots/compose-mid-letter-1280x800.png) |
| Message and log | ![Message and log at 360 by 640](docs/screenshots/compose-message-and-log-360x640.png) | ![Message and log at 390 by 844](docs/screenshots/compose-message-and-log-390x844.png) | ![Message and log at 1280 by 800](docs/screenshots/compose-message-and-log-1280x800.png) |
| Menu open | ![Menu open at 360 by 640](docs/screenshots/compose-menu-open-360x640.png) | ![Menu open at 390 by 844](docs/screenshots/compose-menu-open-390x844.png) | ![Menu open at 1280 by 800](docs/screenshots/compose-menu-open-1280x800.png) |

These images were taken before the suggestion strip was added, so Compose now also shows up to three suggestions under the message. Regenerate them with `npm run screenshots`, which drives the app with Space keydown and keyup only.

Screenshots still to add:

- *[Placeholder] Quick phrases screen*
- *[Placeholder] Alarm overlay ("Help needed")*
- *[Placeholder] The "Ready offline" note*
- *[Placeholder] "Update ready" in the action menu*

## The first minute

1. Open <https://gameboy-prime.github.io/sounder/>. The Welcome screen says: "The key fell silent in 1999. Press anything to wake it."
2. Press the switch once (Space, a tap anywhere on the screen, or a gamepad button). Compose opens. That first press is not keyed.
3. The empty message line says "Tap the key for E". Tap once (a short press) and wait: the letter pause ring drains and E appears in the message.
4. Watch the Morse tree. A tap goes left (dot), a hold goes right (dash), and the next two letters are always lit, so you never need to memorise the code before saying something. The hold meter under the tape shows a press growing from dot to dash to menu while the switch is down.
5. To speak, long hold to open the action menu, tap until "Speak" is highlighted, then hold. The message is spoken and moves to the conversation log.

The first time the app has been cached for offline use, a small "Ready offline" note appears at the top. It does not take focus or the switch; your next press works as normal, and its release hides the note.

## Features

### Available

- **Keying** (`src/engine/keyer.ts`, `classifier.ts`). One-switch mode: a short press is a dot, a longer press is a dash, a long hold opens the menu. Two-switch mode (one switch for dots, one for dashes) is implemented in the engine and the input sources, but there is no setting to turn it on yet (see Planned).
- **Switch sources** (`src/input/`). Keyboard (`keyboard-source.ts`), pointer, meaning mouse, touch and pen (`pointer-source.ts`), and gamepad (`gamepad-source.ts`), merged into one stream of down and up events by `hub.ts`. Key auto-repeat is ignored; window blur, tab hide and pointer cancel count as a release so a press cannot get stuck; presses shorter than the minimum press (30 ms) are ignored as bounce or tremor.
- **Adaptive timing** (`src/engine/adaptive.ts`, `effective-timing.ts`). The dot/dash threshold follows the operator's recent presses, separately for each switch source. The long hold, letter pause and word pause may lengthen for a slower operator but are never shorter than configured (Farnsworth spacing).
- **Live Morse tree, paper tape, hold meter and brass key** (`src/ui/compose/`, `src/ui/shared/`). The tree lights the current path; the tape records each dot and dash with the decoded letter beneath, and strikes through a sequence that matches nothing; the key fills at least a third of a phone screen and shows the active switch source.
- **Message and conversation log** (`src/compose/composer.ts`, `session.ts`). Large type, sentence case as you key, and the pronoun I always a capital. The message and log survive moving between screens.
- **Speech** (`src/speech/speaker.ts`). The browser's built-in speech synthesis. If no voice is available, Compose says so on screen.
- **Sound** (`src/speech/sound-service.ts`). A sine sidetone while the switch is down (Tone, the default), click and clack (Sounder), or Off, with quiet cues for a committed letter, a rejected sequence, the menu opening and an item chosen. Synthesised with the Web Audio API; there are no audio files.
- **Suggestions** (`src/compose/suggest/`, `src/ui/compose/suggestion-service.ts`). Up to three completions of the word being keyed, ranked by a bundled list of 9,964 English words and lifted by the words the operator has spoken; next-word suggestions after a space, from the operator's own word pairs. The word list loads as a separate chunk after Compose first shows.
- **Shorthand** (`src/data/shorthand.ts`). Telegraph-style abbreviations expand when accepted: `pls` please, `ty` thank you, `u` you, `ur` your, `wtr` water, `msg` message, `tmrw` tomorrow, `abt` about, `ok` okay, `rn` right now. Shorthand is never expanded automatically.
- **Learned words** (`src/state/vocabulary*.ts`). Words and word pairs are learned only from spoken messages. "Clear learned words" in the menu forgets them after a confirmation.
- **Quick phrases** (`src/ui/phrases/`, `src/state/phrases*.ts`). Yes, No, Thank you, I need help, I am in pain, I am thirsty, I need the bathroom, Please wait and I love you, then "Add current message", "Edit phrases" (Move up, Delete, Restore defaults) and "Back".
- **Alarm** (`src/engine/alarm-machine.ts`, `src/speech/alarm-sound.ts`, `src/ui/alarm/`). Keying SOS (`...---...`) or choosing Alarm in the menu shows a full-screen "Help needed" overlay over any screen, sounds a loud, slow two-tone alarm and speaks "I need help" once. Taps and holds do not stop it; a long hold does, as soon as the press reaches the long hold. A carer can also press the "Stop alarm" button.
- **Offline and installable** (`vite.config.ts`, `src/app/pwa-*.ts`). A web manifest and a service worker that precaches the app shell, the fonts, the word list and all data, so after the first load Sounder works with no connection. It can be installed to the home screen from the browser's menu.
- **Updates on the operator's terms** (`src/app/pwa-status.ts`, `src/ui/compose/menu-registry.ts`). When a new version has been downloaded, it is announced once ("Update ready in the menu") and "Update ready" appears in the action menu between Alarm and Close. Nothing reloads by itself. Choosing it asks first, with Cancel highlighted; "Update now" reloads once into the new version and keeps the message and conversation log.

### Planned, not available yet

- **Learn** (the guided first minute and lessons by letter frequency), **Settings** (input source, keying mode, timing, voice, sound, theme, text size, reduced motion) and **About**. These screens exist as placeholders that say so; any press returns to Compose. Until Settings exists, Sounder uses the defaults below, follows the system's reduced-motion setting, and uses the Telegraph theme. The High contrast and Paper themes are defined in `src/ui/theme.css` but cannot be chosen yet.
- **Blink switch.** A deliberate blink seen by the camera as the switch. Only the source name `blink` and its minimum press (250 ms) are reserved in the code; there is no camera source, so blink input does not work today.
- **Sentence expansion**, turning a string of shorthand into a full sentence.
- **Ghost operator**, a development tool that keys Morse into the running app with human-like timing. The folder `tools/ghost-operator/` is reserved and empty.

### Privacy and storage

There are no accounts, no analytics and no requests to any other website. Everything is stored in this browser under keys that start with `sounder:v1:`:

| Key | Storage | Holds |
|---|---|---|
| `sounder:v1:compose-settings` | localStorage | Sound mode, voice, text size and keying mode (defaults for now) |
| `sounder:v1:vocabulary` | localStorage | Learned words, word pairs and the operator's shorthand |
| `sounder:v1:phrases` | localStorage | The quick phrases |
| `sounder:v1:offline-ready-seen` | localStorage | Whether the "Ready offline" note has been shown |
| `sounder:v1:carry-over` | sessionStorage | The message and log, for the one reload that applies an update; deleted when read |

## Controls

Every feature works with one switch that reports only down and up. There are three gestures:

| Gesture | In Compose | In menus and lists |
|---|---|---|
| **Tap** (short press) | Dot | Move to the next item (wraps) |
| **Hold** (longer press) | Dash | Choose the highlighted item |
| **Long hold** | Open the action menu | Go back or close |

Default timing, from `src/engine/config.ts`: unit 240 ms (5 words per minute); a press longer than 2 units (480 ms) is a dash; a long hold is 7 units (1,680 ms); the letter pause is 4 units (960 ms); the word pause is 9 units (2,160 ms); presses under 30 ms are ignored.

| Switch | One switch | Two switches (engine only, no setting yet) |
|---|---|---|
| Keyboard | Space | F for dots, J for dashes |
| Pointer | The on-screen brass key (any tap on Welcome) | — |
| Gamepad | Any button | Button A (0) for dots, B (1) for dashes |

**Action menu**, opened with a long hold in Compose, in this order: up to three suggestions, Space, Delete, Speak, Phrases, Clear message, Clear learned words, Alarm, Update ready (only while an update waits), Close. Clear message and Clear learned words ask first, with Cancel highlighted.

**Command codes** for experienced operators, shown as hints in the menu: `..--` space, `.-.-` delete the last character, `---.` delete the last word, `.-.-.` speak, `...---...` alarm (SOS as one unbroken sequence).

**Quick phrases**: from Compose, long hold, tap to Phrases, hold. Tap moves, hold speaks the highlighted phrase, long hold goes back one level, or to Compose from the top list.

## Running locally

Prerequisites: Node.js 26 (the current LTS; `package.json` `engines` is `26.x`, and the deploy workflow reads it) and npm. Earlier versions may work but print an engine warning on `npm install`.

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
| `npm run check` | Typecheck, lint and `npm run test`. Run before every commit |
| `npm run test:e2e` | Playwright: the switch flows on the dev server (Desktop Chrome and Pixel 5), plus the offline, deploy-path, "Ready offline" and update tests and the performance test on the production preview |
| `npm run test:e2e:preview` | The same, with the switch flows also on the production preview (service workers blocked there) |
| `npm run screenshots` | Regenerate `docs/screenshots/` |

End-to-end tests need the Playwright browsers: `npx playwright install --with-deps`.

- **Property-based tests.** 45 `*.property.test.ts` files (fast-check) sit next to the code in `src/` and `tools/`. The Morse engine invariants (round trip, no collisions, timing tolerance, adaptive convergence and bounds, totality, one press one meaning, two-switch equivalence, single space, scan wrap, pause floor) are in `src/engine/`.
- **Switch-only end-to-end tests.** Every flow in `tests/e2e/` is driven with Space keydown and keyup only, with Playwright's fake clock and a fake `speechSynthesis`. `offline.spec.ts` loads the production build, goes offline, reloads and keys a letter; `update.spec.ts` serves a second build and applies it from the menu.
- **Accessibility.** `@axe-core/playwright` checks Welcome, Compose, the menu, Phrases, a confirmation and the Alarm with colour contrast on; Compose, Phrases, the Edit list, a confirmation and the Alarm are also checked in the High contrast and Paper themes.
- **Timing test.** `src/compose/suggest/suggest.perf.test.ts` asserts the median and 99th percentile of about 3,000 suggestion lookups after a warm-up, running on its own, so it is stable on a shared two-core CI runner. The comment at the top of the file explains why. `.github/workflows/perf-soak.yml` runs `npm run check` 20 times on GitHub's runner to confirm it.

## Project structure

```
.github/workflows/  deploy.yml (GitHub Pages) and perf-soak.yml (20 runs of npm run check)
.kiro/              Steering, specs, hooks, the switch-auditor agent and MCP settings
public/icons/       icon.svg and the PNG icons generated from it
src/
  engine/           Morse codec, press classifier, adaptive and effective timing, keyer, scan, alarm state machine
  input/            Keyboard, pointer and gamepad sources and the hub that merges them
  compose/          Message composer, session (message, log and timing across screens)
    suggest/        Suggestion logic: tokens, word index, ranking, shorthand, learning
  speech/           Speech synthesis, sidetone and cues, alarm sound
  state/            Persisted stores: settings, vocabulary, phrases, the "Ready offline" flag
  data/             Word list (lazy chunk), blocklist, shorthand, default phrases
  ui/
    alarm/          Alarm overlay, stop meter and alarm controller
    compose/        Compose screen: tree, tape, message, log, suggestions, action menu, controller
    learn/          Placeholder (planned)
    phrases/        Quick phrases screen, navigator and controller
    settings/       Placeholder (planned)
    shared/         Welcome, header, brass key, hold meter, scan list, live region, "Ready offline" note, screen hub
    theme.css       Design tokens
  app/              App shell, screen switching, services, PWA registration and status, carry-over
tests/e2e/          Playwright tests, switch-only
tools/
  check-bundle-budget.mjs, check-pwa-build.mjs, pwa-constants.mjs   Build checks and shared PWA constants
  icons/            Icon generator and PNG reader
  hooks/            Scripts run by Kiro hooks (offline-guard, write-guard)
  word-list/        Word-list and blocklist generator and checker
  ghost-operator/   Reserved for the planned ghost operator (empty)
docs/               Build log and screenshots
```

Dependencies point one way: `engine ← input ← compose ← ui ← app`, with `speech` and `state` beside them. The engine imports nothing from React, the DOM or any other folder, and `ui` never imports `app`. `src/compose/layering.test.ts` checks these rules for the compose, state, speech, data, alarm and phrases code.

## How Kiro built Sounder

Sounder was built with the Kiro CLI (`kiro-cli chat`) in headless sessions. For each feature, the spec (requirements in EARS form, a design and a task list) was written in spec mode, then implemented in the same session in default mode. The record of every task, with what changed and what went wrong, is in [docs/build-log.md](docs/build-log.md).

**Specs** (`.kiro/specs/`): `morse-engine`, `switch-input`, `compose-screen`, `compose-design-pass`, `suggestions-and-shorthand`, `phrases-and-alarm` and `offline-and-deploy`. Each has `requirements.md`, `design.md` and `tasks.md`.

**Steering** (`.kiro/steering/`), included in every session: `product.md` (who it is for and the principles), `one-switch.md` (the three gestures and what a feature may never require), `morse-engine.md` (code table, timing and the invariants to prove), `design-language.md` (colour, type, the four signature elements), `tech.md` (stack, hard constraints, testing rules) and `structure.md` (folders, layering, naming).

**Hooks** (`.kiro/hooks/`):

| Hook | Trigger | What it does |
|---|---|---|
| `write-guard` | Before a shell command | Blocks shell redirection, `tee`, `sed -i` and heredocs into `src/`, `tests/` or `tools/`, so files are written with Kiro's file tools and the file hooks run (`tools/hooks/write-guard.mjs`) |
| `offline-guard` | After a file under `src/` is saved | Fails on `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `sendBeacon` or an `http(s)` import (`tools/hooks/offline-guard.mjs`) |
| `engine-guard` | After a file in `src/engine`, `src/input` or `src/compose` is saved | Runs the related Vitest tests and sends failures, including fast-check counter-examples, back to the agent |
| `one-switch-review` | After a new component is created under `src/ui/` | Asks the agent to review it against `one-switch.md` and fix what fails |
| `build-log` | After a spec task finishes | Asks the agent to append one row to `docs/build-log.md` |
| `check-on-stop` | When the agent ends its turn | Runs `npm run check` and sends any failure back |

**Custom agent** (`.kiro/agents/switch-auditor.json`): `switch-auditor` uses the running app the way a one-switch operator would, with only Space down and up through the Playwright MCP server, and reports findings against `one-switch.md` without editing files.

**MCP servers** (`.kiro/settings/mcp.json`): `context7`, used to read current library documentation before calling an API (vite-plugin-pwa, Vitest and Playwright in this spec), and `playwright`, used by the switch-auditor agent to drive a browser.

**Property-based testing.** `tech.md` asks for property tests next to every engine module and treats a failing property as a finding. Two examples from the build log:

- `morse-engine` task 7: the adaptive convergence property found that a starting unit of 561 ms against a 60 ms dot needed 13 presses, not 12, before the threshold sat between dots and dashes.
- `morse-engine` task 20.3: the two-switch equivalence property found that "?)" at a 60 ms unit decoded as "?NTT"; the shrunk input is kept as a regression test.

## Medical disclaimer

Sounder is not a medical device. It is a communication aid. It has not been evaluated or approved by any regulatory authority.

## Licence

MIT. See [LICENSE](LICENSE). Third-party fonts and data files, with their sources and licences, are listed in [NOTICE.md](NOTICE.md).
