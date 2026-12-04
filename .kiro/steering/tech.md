---
inclusion: always
---

# Technology

Sounder is a static, client-only web app. There is no backend. Keep it that way unless a spec explicitly says otherwise.

## Stack

| Concern | Choice |
|---|---|
| Language | TypeScript, `strict` on, no `any` without a comment explaining why |
| Build | Vite |
| UI | React with function components and hooks |
| Styling | Tailwind CSS v4, with design tokens declared once in `src/ui/theme.css` |
| State | Zustand for settings and vocabulary, with its `persist` middleware (localStorage) |
| Speech | Web Speech API (`speechSynthesis`) |
| Sound | Web Audio API, synthesised. No audio files |
| Switch input | Keyboard events, Pointer Events, Gamepad API |
| Blink input (stretch) | `@mediapipe/tasks-vision` Face Landmarker, loaded only when enabled |
| Offline | `vite-plugin-pwa` (Workbox precache) |
| Unit and property tests | Vitest and fast-check |
| End-to-end tests | Playwright, with `@axe-core/playwright` for accessibility checks |
| Lint and format | ESLint and Prettier |
| Fonts | Self-hosted through `@fontsource` packages. No font CDNs |

Use the current Node LTS and npm. Before adding or calling a library, check its current documentation through the docs MCP server rather than relying on memory. Do not invent APIs.

## Commands

| Command | Purpose |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` | Type-check and build to `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run test` | Unit and property tests, single run |
| `npm run test:e2e` | Playwright end-to-end tests |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run format` | Prettier over the repository (width 100). A hook also formats each saved file |
| `npm run format:check` | Fail when any file is not Prettier-formatted |
| `npm run check` | Typecheck, lint, format check and unit tests together. Run before every commit |
| `npm run media` | Rebuild the cover image and the link-preview image from the production build in `dist/` |

## Hard constraints

- **No network at runtime.** After the app shell loads, nothing is fetched from another origin. No analytics, no telemetry, no remote fonts, no remote models. Assets needed offline are bundled or precached.
- **No accounts and no server state.** Everything persists in localStorage under a single versioned key namespace (`sounder:v1:*`), with a migration path when the shape changes.
- **Time is injected.** Engine code never calls `Date.now()`, `performance.now()` or `setTimeout` directly. Timestamps and timers come in through parameters so tests can run on virtual time.
- **Input latency.** A press must produce visual and audible feedback within one animation frame. Do no heavy work in input handlers.
- **Works on a cheap phone.** Target a 360 px wide viewport and a mid-range Android device. Keep the initial JavaScript under 200 kB gzipped, excluding the lazily loaded blink model.
- **Browser support.** Current Chrome, Edge, Safari and Firefox on desktop and mobile. Where a feature is missing (for example no speech voices), degrade with a clear on-screen explanation.
- **Licences.** Every dependency and data file must have a licence compatible with this repository's open-source licence. Record third-party data (word list, fonts) in `NOTICE.md` with source and licence.

## Testing rules

- Every engine module has property-based tests next to it, named `*.property.test.ts`. The invariants to cover are listed in `morse-engine.md`.
- Example-based unit tests are named `*.test.ts` and sit next to the code.
- End-to-end tests live in `tests/e2e/` and drive the app with switch key events only (see `one-switch.md`).
- A failing property test is a finding, not noise. Keep the shrunk counter-example as a regression test.
- Do not weaken or delete a test to make a task pass. Fix the code or raise the conflict.

## Conventions

- Named exports only. No default exports except where a tool requires one.
- Pure functions and reducers in the engine. Side effects (audio, speech, storage, camera) live behind small interfaces in their own modules so they can be faked in tests.
- No new runtime dependency without a one-line justification in the design document of the spec that adds it.
- Create and edit files with Kiro's file tools (write, str_replace), never with shell redirection such as cat >, echo >, tee or sed -i, so that the file hooks run on every change.
- Commit small and often, with imperative messages ("Add adaptive timing"). One logical change per commit.

## Code style

Prettier owns layout. These rules cover what Prettier cannot.

- **Names.** Use the domain vocabulary of `structure.md` and `morse-engine.md` (operator, press, tap, hold, unit, letter pause, scan). No abbreviations except well-known ones (`ms`, `id`, `wpm`, `url`).
- **One responsibility per module, one task per function.** Split a function or closure that grows past about 60 lines or holds many unrelated pieces of state. A file over about 300 lines (tests and generated data excluded) needs a stated reason in its header comment.
- **Logic out of components.** Pure logic lives in plain TypeScript modules with tests. React components render state and forward events only.
- **Comments explain why**, never restate what the code says. No commented-out code, dead code, unused exports or stray debug logging.
- **Errors are handled where they can be acted on**, with a message that says what happened and what to do next. No empty `catch` blocks: a deliberate ignore carries a comment saying why it is safe.
- **Tests read as specifications.** Name each test for what the operator experiences, test one behaviour per test, and never copy logic from the code under test to compute an expected value.
