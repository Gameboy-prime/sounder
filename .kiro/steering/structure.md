---
inclusion: always
---

# Project structure

```
.kiro/                 Kiro steering, specs, hooks, agents and settings (committed)
public/                Static assets, icons, web manifest
src/
  engine/              Morse codec, press classification, adaptive timing, keyer and scan state machines
  input/               Switch sources: keyboard, pointer, gamepad, blink. Each emits SwitchEvents
  compose/             Message composer, suggestions, shorthand, conversation log
  speech/              Speech synthesis, sidetone and sounder audio, alarm
  state/               Persisted stores: settings, vocabulary, phrases
  data/                Word list, shorthand dictionary, default phrases, lessons
  ui/
    about/             About screen and its timeline
    alarm/             Alarm overlay, stop meter and alarm controller
    compose/           Compose screen: tree, tape, message, suggestions, action menu
    learn/             First-minute guide and lessons
    phrases/           Quick phrases screen: navigator, controller and screen
    settings/          Settings screens
    shared/            Shared components and logic: welcome, header, key, hold meter, scan list, scan gesture, live region, screen hub
    tour/              How Sounder works: the four-card tour, its navigator, connector and illustrations
    theme.css          Design tokens
  app/                 App shell, screen switching, PWA registration
tests/
  e2e/                 Playwright tests, switch-only
tools/
  hooks/               Scripts run by Kiro hooks (offline-guard, write-guard)
  icons/               Icon generator
  media/               Cover and link-preview image scripts
  word-list/           Word-list and blocklist generator and checker
  *.mjs                Build checks and shared PWA constants
docs/                  Screenshots and notes for the submission
  media/               The cover image (docs/media/cover.png)
```

## Layering

Dependencies point one way only:

```
engine  <-  input  <-  compose  <-  ui  <-  app
              ^           ^
           speech       state
```

- `engine/` is pure TypeScript. It imports nothing from React, the DOM, or any other `src/` folder.
- `input/` converts browser events into `SwitchEvent`s and knows nothing about Morse.
- `compose/` holds the logic of writing a message. It has no React imports; the UI subscribes to it.
- `speech/` and `state/` expose small interfaces. Other code depends on the interface, not the browser API.
- `ui/` renders state and forwards switch events. No Morse or timing logic in components.
- `tools/` is never imported by `src/`.

If a change needs an import that goes against the arrows, the design is wrong. Stop and rethink it.

## Naming

- Files and folders: `kebab-case`. React component files: `PascalCase.tsx`, one component per file.
- Types and components: `PascalCase`. Functions and variables: `camelCase`. Constants: `SCREAMING_SNAKE_CASE`.
- Tests sit next to the code: `keyer.ts`, `keyer.test.ts`, `keyer.property.test.ts`.
- Domain words are fixed. Use them exactly: **operator** (the user), **partner** (who they talk to), **switch**, **press**, **tap**, **hold**, **long hold**, **element** (a dot or a dash), **unit** (the base time length), **letter pause**, **word pause**, **scan**.

## Screens

There is no URL router. The app shell holds a single `screen` value: `welcome`, `tour`, `compose`, `learn`, `phrases`, `settings`, `about`. The alarm is an overlay that can appear over any screen.

## Documentation

- `README.md` explains what Sounder is, how to run it, how to test it and how Kiro was used to build it.
- `NOTICE.md` lists third-party data and fonts with their licences.
- Keep the README current when commands, structure or features change.
