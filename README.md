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
| `npm run build` | Type-check and build to `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run test` | Unit and property tests (single run) |
| `npm run test:e2e` | Playwright end-to-end tests |
| `npm run screenshots` | Regenerate the README screenshots in `docs/screenshots/` (needs the dev server's port free, or an existing one on 5173) |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript type-check only |
| `npm run check` | Typecheck + lint + unit tests (run before every commit) |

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
  compose/       Message composer, suggestions, shorthand, conversation log
  speech/        Speech synthesis, sidetone, sounder audio, alarm
  state/         Persisted stores: settings, vocabulary, phrases
  data/          Word list, shorthand dictionary, default phrases, lessons
  ui/
    compose/     Compose screen components
    learn/       First-minute guide and lessons
    phrases/     Quick phrases screen
    settings/    Settings screens
    shared/      Shared components (WelcomeScreen, scan list, dialogs)
    theme.css    Design tokens and base styles
  app/           App shell, screen switching, PWA registration
tests/e2e/       Playwright tests (switch-only flows)
tools/
  ghost-operator/ MCP server for testing with human-like timing (dev only)
  hooks/          Scripts run by Kiro hooks (offline-guard), with tests
docs/            Screenshots and submission notes
```

Dependency flow: `engine ← input ← compose ← ui ← app`. Nothing imports against these arrows.

---

## The Compose screen

Compose is where the operator keys Morse and Sounder speaks it. The first press of any switch on Welcome opens it, and that press is not keyed.

Switch path: tap is a dot, hold is a dash, long hold opens the action menu (Space, Delete, Speak, Clear message, Close). In the menu, tap moves to the next item, hold chooses, long hold closes. Command codes also work: `..--` space, `.-.-` delete, `---.` delete word, `.-.-.` speak, `...---...` alarm request.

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
