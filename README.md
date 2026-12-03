# Sounder

A single-switch Morse communicator that speaks for people who cannot speak or type.

Sounder turns Morse code keyed with one switch — a key press, a screen tap, an adaptive controller button, or a deliberate blink — into text and speech. It runs in any modern browser, works offline, requires no account, and keeps everything the operator writes on their own device.

It is a Kiroween 2026 entry in the **Resurrection** category. Morse code was retired from maritime service in 1999. Sounder brings it back for the one job nothing has replaced it at: writing with one button.

---

## Who it is for

| Person | Role |
|---|---|
| **Operator** | A person with a severe motor or speech impairment who has one reliable movement. |
| **Partner** | The family member, nurse or friend who reads the screen and hears the spoken message. |
| **Helper** | Whoever sets the device up once — setup takes under a minute and needs no account. |

---

## Running the app

**Prerequisites:** Node.js 20 or later, npm 10 or later.

```bash
# Install dependencies
npm install

# Start the development server
npm run dev
```

Then open <http://localhost:5173> in a browser.

---

## Commands

| Command | Purpose |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` | Type-check, build to `dist/`, then check the bundle budget: initial JavaScript under 200 kB gzipped, the word list in its own chunk and in the service-worker precache (`tools/check-bundle-budget.mjs`) |
| `npm run preview` | Serve the production build locally |
| `npm run test` | Unit and property tests (single run) |
| `npm run test:e2e` | Playwright end-to-end tests |
| `npm run screenshots` | Regenerate the README screenshots in `docs/screenshots/` (needs the dev server's port free, or an existing one on 5173) |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript type-check only |
| `npm run check` | Typecheck + lint + unit tests (run before every commit) |
| `npm run data:word-list` | Check `src/data/word-list.ts` and `src/data/blocklist.ts` byte for byte against the pinned upstream sources (needs network; see `tools/word-list/README.md`) |

End-to-end tests require Playwright browsers:

```bash
npx playwright install --with-deps
```

---

## Project structure

```
.kiro/           Kiro steering, specs, hooks, agents and settings
public/          Static assets, icons, web manifest
src/
  engine/        Morse codec, press classification, adaptive timing, keyer, scan
  input/         Switch sources (keyboard, pointer, gamepad, blink) and the hub that merges them into one press stream
  compose/       Message composer and conversation log; session.ts keeps the message, log and timing across screen changes
    suggest/     Pure suggestion logic: tokens, prefix index, ranking, shorthand expanders, learning
  speech/        Speech synthesis, sidetone, sounder audio, alarm
  state/         Persisted stores: settings, vocabulary (learned words and shorthand), phrases
  data/          Word list (lazy chunk), blocklist, shorthand dictionary, default phrases, lessons
  ui/
    alarm/       Alarm overlay, stop meter and the alarm controller
    compose/     Compose screen components
    learn/       First-minute guide and lessons
    phrases/     Quick phrases screen, its navigator and controller
    settings/    Settings screens
    shared/      Shared components and logic: Welcome, header, brass key, hold meter, scan list and scan gesture, live region, screen placeholder, screen hub
    theme.css    Design tokens and base styles
  app/           App shell, screen switching, PWA registration
tests/e2e/       Playwright tests (switch-only flows)
tools/
  ghost-operator/ MCP server for testing with human-like timing (dev only)
  hooks/          Scripts run by Kiro hooks (offline-guard), with tests
  word-list/      Word-list and blocklist generator and checker, allowlist, source notes
  check-bundle-budget.mjs  Bundle budget and precache check run by `npm run build`
docs/            Screenshots and submission notes
```

Dependency flow: `engine ← input ← compose ← ui ← app`. Nothing imports against these arrows.

---

## The Compose screen

Compose is where the operator keys Morse and Sounder speaks it. The first press of any switch on Welcome opens it, and that press is not keyed.

Switch path: tap is a dot, hold is a dash, long hold opens the action menu (suggestions first, then Space, Delete, Speak, Phrases, Clear message, Clear learned words, Alarm, Close). In the menu, tap moves to the next item, hold chooses, long hold closes. Command codes also work: `..--` space, `.-.-` delete, `---.` delete word, `.-.-.` speak, `...---...` (SOS) raises the alarm.

Timing adapts to the operator's rhythm, but the long hold, letter pause and word pause are never shorter than their configured values (Farnsworth spacing), so a quick operator still gets the pauses they set. Sentence case applies as the message is keyed, and the pronoun I (and I'm, I'll, I've, I'd) is always a capital.

### Suggestions and shorthand

Fewer presses per message is the main metric, so Compose suggests words:

- **Completions.** Up to three words that start with the word being keyed, ranked by a bundled list of 9,964 English words by frequency and lifted by the words the operator has spoken.
- **Next words.** Right after a space, the words the operator has said after the previous word. With no history, nothing is guessed. If the word just finished is a shorthand, its expansion comes first ("wtr " offers "wtr → Water"); if it is not a known word but starts one, its completions come next. Accepting one of those replaces the finished word and keeps one space, so "wtr " becomes "Water ".
- **Shorthand.** Telegraph abbreviations expand: `pls` please, `ty` thank you, `u` you, `ur` your, `wtr` water, `msg` message, `tmrw` tomorrow, `abt` about, `ok` okay, `rn` right now. A known abbreviation's expansion is always the first suggestion, shown as "wtr → Water".

The strip under the message shows the suggestions. To accept the top one, long hold (the menu opens with it highlighted), then hold. Taps reach the second and third. Accepting replaces the word being keyed and adds one space; sentence case applies, so "wtr" at the start becomes "Water ". Shorthand is never expanded automatically.

Learned words and word pairs come only from messages that are spoken. They stay in this browser (`localStorage`, `sounder:v1:vocabulary`). "Clear learned words" in the menu forgets them after a switch-selectable confirmation (Cancel is highlighted first). Words on a blocklist are never suggested from the bundled word list, but a word the operator has spoken is theirs and is suggested like any other learned word; the operator can always key and speak any word. Care and body words an operator may need with a carer or clinician are kept off the blocklist. The word list loads as a separate, precached chunk after Compose first renders, so it costs nothing at start-up and works offline. If it cannot load, shorthand and learned words keep working and the log says so. Data sources and licences are in [NOTICE.md](NOTICE.md).

The pure logic is in `src/compose/suggest/`, the store in `src/state/vocabulary*.ts`, and the wiring in `src/ui/compose/suggestion-service.ts`. The end-to-end flows, including keying "WTR" and accepting "Water ", are in `tests/e2e/compose-suggestions.spec.ts`.

Logic lives in `src/compose` (composer reducer), `src/speech` (speaker, sound), `src/state` (settings) and `src/ui/compose` (controller and components). End-to-end flows are in `tests/e2e/compose-*.spec.ts` and use only Space keydown and keyup with a fake clock and a fake `speechSynthesis`.

### How it looks

The design is "a telegraph office at night": one lamp, a brass key, a strip of paper tape. On a phone it is one column with 16 px gutters: a slim header (the wordmark, and quiet chips for the active switch source and the speed in words per minute), the last messages as a short conversation, the message in large type with a brass caret, the Morse tree, the paper tape with its print head, the hold meter, one calm status line and the brass key. From 1024 px wide it becomes two columns, up to 1200 px: header, log and message on the left; tree, tape, meter and key on the right.

The tree is laid out by a pure function (`src/ui/compose/tree-layout.ts`) from the width it has, so no two nodes overlap from 320 to 1440 px. This is checked as a property test.

| | Phone 360 × 640 | Phone 390 × 844 | Desktop 1280 × 800 |
|---|---|---|---|
| Welcome | ![Welcome at 360 by 640](docs/screenshots/welcome-360x640.png) | ![Welcome at 390 by 844](docs/screenshots/welcome-390x844.png) | ![Welcome at 1280 by 800](docs/screenshots/welcome-1280x800.png) |
| Compose, empty | ![Compose empty at 360 by 640](docs/screenshots/compose-empty-360x640.png) | ![Compose empty at 390 by 844](docs/screenshots/compose-empty-390x844.png) | ![Compose empty at 1280 by 800](docs/screenshots/compose-empty-1280x800.png) |
| Mid-letter, switch held | ![Mid-letter at 360 by 640](docs/screenshots/compose-mid-letter-360x640.png) | ![Mid-letter at 390 by 844](docs/screenshots/compose-mid-letter-390x844.png) | ![Mid-letter at 1280 by 800](docs/screenshots/compose-mid-letter-1280x800.png) |
| Message and log | ![Message and log at 360 by 640](docs/screenshots/compose-message-and-log-360x640.png) | ![Message and log at 390 by 844](docs/screenshots/compose-message-and-log-390x844.png) | ![Message and log at 1280 by 800](docs/screenshots/compose-message-and-log-1280x800.png) |
| Menu open | ![Menu open at 360 by 640](docs/screenshots/compose-menu-open-360x640.png) | ![Menu open at 390 by 844](docs/screenshots/compose-menu-open-390x844.png) | ![Menu open at 1280 by 800](docs/screenshots/compose-menu-open-1280x800.png) |

Regenerate them with `npm run screenshots`. They are driven with Space keydown and keyup only.

## Quick phrases

Things said often, spoken with a few presses: "Yes", "No", "Thank you", "I need help", "I am in pain", "I am thirsty", "I need the bathroom", "Please wait" and "I love you" to start with.

Switch path: in Compose, long hold opens the menu, taps reach Phrases, a hold chooses it. On the Phrases screen, tap moves the highlight to the next item (it wraps), hold chooses, and long hold goes back one level, or to Compose from the top list. Choosing a phrase speaks it, writes it in the conversation log and keeps it highlighted; "Thank you" from Compose is long hold, taps to Phrases, hold, tap, tap, hold. After the phrases come:

- **Add current message**: adds the Compose message as a new phrase at the end. It is marked unavailable, with the reason on screen, when the message is empty, already a phrase, longer than 120 characters, or the list is full.
- **Edit phrases**: each phrase, then Restore defaults, then Back. Choosing a phrase offers Move up, Delete and Back. Delete and Restore defaults ask first: Cancel is highlighted, a tap moves to the action and a hold confirms.
- **Back**: returns to Compose, the same as a long hold.

Nothing moves or closes on a timer. The message, log and timing are kept while Phrases is open (`src/compose/session.ts`). Phrases are saved in this browser (`localStorage`, `sounder:v1:phrases`); if storage is not available, the screen says changes will be lost when the page closes.

The phrase operations and store are in `src/state/phrases*.ts`, the screen's pure navigator and its controller in `src/ui/phrases/`, and the shared scan list and scan gesture in `src/ui/shared/`.

## Alarm

Keying SOS (`...---...`) in Compose, or choosing Alarm in the menu, calls a carer. A full-screen "Help needed" overlay appears above any screen, a loud, slow two-tone alarm (960 Hz and 720 Hz, half a second each) sounds at full volume in every sound mode, and "I need help" is spoken once. The message is left unchanged.

Taps and holds do not stop the alarm, so repeated presses in distress cannot end it by accident. A long hold stops it as soon as the press reaches the operator's long hold, with the switch still down; a stop meter fills while the switch is held, and the release is ignored. A carer can also press the Stop alarm button with a pointer or Enter; the switch key never activates it. The border band changes once a second at most, and not at all with reduced motion. If the sound is blocked or unavailable, or speech is unavailable, the overlay says so.

The pure alarm state machine is `src/engine/alarm-machine.ts`, the sound `src/speech/alarm-sound.ts`, and the overlay and its controller `src/ui/alarm/`.

## Tests

Unit and property tests (`npm run test`, Vitest and fast-check) sit next to the code. Engine invariants are in `src/engine/*.property.test.ts`. For Phrases and the Alarm: `src/state/phrases.property.test.ts` and `phrases-persist.property.test.ts` (no duplicates, the length changes only on add and delete, restore defaults, the stored-data parser), `src/state/phrases*.test.ts`, `src/engine/alarm-machine*.test.ts`, `src/speech/alarm-sound.property.test.ts` and `sound-service.test.ts` (alarm tones and gain with a fake audio context), `src/compose/composer-phrase.property.test.ts` and `session.test.ts`, `src/ui/phrases/` (navigator properties, controller, screen), `src/ui/alarm/` (controller, overlay, stop meter), `src/ui/shared/` (scan list, scan gesture, live region), and `src/app/App.test.tsx` (the overlay above every screen).

End-to-end tests (`npm run test:e2e`, Playwright) are in `tests/e2e/` and use only Space keydown and keyup with a fake clock and a fake `speechSynthesis`: `compose-*.spec.ts`, `welcome.spec.ts`, `phrases.spec.ts` (speak "Thank you", the edit flow, long hold back one level), `alarm.spec.ts` (SOS and the menu item, stopping with a long hold) and `phrases-alarm-a11y.spec.ts` (axe with colour contrast on Phrases, the Edit list, a confirmation and the Alarm in all three themes, and the 360 × 640 layout).

## One-switch rule

Every feature must be fully usable with a single switch that can only report "down" and "up". Keyboard, pointer, gamepad and blink are different ways of delivering the same two events. The three gestures are:

| Gesture | While composing | Everywhere else |
|---|---|---|
| **Tap** (short press) | Dot | Move to next item |
| **Hold** (longer press) | Dash | Choose highlighted item |
| **Long hold** | Open action menu | Go back or close |

End-to-end tests complete every user flow using only `keydown` and `keyup` of the switch key. A flow that needs anything else fails the build.

---

## How Kiro was used

This project was built with [Kiro](https://kiro.dev), an agentic IDE. The `.kiro/` directory contains the steering files that guided every decision: product principles, one-switch interaction model, design language, Morse engine specification, project structure, and technology choices. All code was generated and reviewed inside Kiro.

File hooks (`engine-guard`, `offline-guard`, `one-switch-review`) only respond to Kiro's file tools, so files are written with the write and replace tools, never with shell redirection. The `write-guard` hook (`tools/hooks/write-guard.mjs`) blocks shell commands that write into `src/`, `tests/` or `tools/`.

---

## Licence

MIT — see [LICENSE](LICENSE).  
Third-party fonts and data files are listed in [NOTICE.md](NOTICE.md).

> **Medical disclaimer:** Sounder is not a medical device. It is a communication aid. It has not been evaluated or approved by any regulatory authority.
