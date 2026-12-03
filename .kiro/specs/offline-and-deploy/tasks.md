# Implementation Plan: Offline and Deploy

## Overview

The plan follows the five parts of design.md in an order where each step ends integrated and checked. It starts with the Base_Path, because every later build, test and URL depends on it. Next come the build-time tools: the Vitest projects and Perf_Test, the Icon_Set and the PWA build check. The pure runtime modules follow (reducer, seen flag, carry-over) with their properties, then the PWA_Status controller and adapter, the Ready_Note and Update_Item, and the App wiring. The end-to-end tests against the Preview_Server come after the wiring, including the Offline_Test. The Deploy_Workflow and the README come last, followed by the final checkpoint. Checkpoints sit between the parts. All code is TypeScript or plain Node ESM (`.mjs`) for the tools, as in design.md.

### Rules for every task

- **Tick and log.** When a task or sub-task is done, tick it in this file and append one row to `docs/build-log.md` with `fs_append`, in the existing `| date | task | built | notes |` format, with the task named as `offline-and-deploy N.M <title>`. Record anything surprising, including every property counter-example and every deviation from design.md.
- **Tests are findings.** Do not weaken, skip or delete a test, and do not loosen a property, to make a task pass. Fix the code or raise the conflict. Keep each shrunk counter-example as a named example test next to its property.
- **Test files.** Property tests are `*.property.test.ts` next to the code, using fast-check with at least 100 runs and the tag comment `// Feature: offline-and-deploy, Property N: <title>`. Example tests are `*.test.ts` (or `*.test.tsx`) next to the code. Tests of Node tools carry `// @vitest-environment node`. End-to-end tests live in `tests/e2e/` and operate Sounder only with Space keydown and keyup, using the helpers in `tests/e2e/helpers/switch.ts`. Network state, the fake clock and read-only inspection are test set-up.
- **Time is injected.** New code under `src/` calls no `Date.now()`, `performance.now()` or `setTimeout`. Only the Perf_Test, the Node tools and Playwright may read a clock.
- **Files.** Create and edit files with the file tools (`fs_write`, `str_replace`, `fs_append`), never with shell redirection (`cat >`, `echo >`, `tee`, `sed -i`). The generated icon PNGs are written by the Icon_Generator script itself, which is allowed.
- **Docs first.** Before calling a library or GitHub Action API, confirm it in the current docs through the docs MCP server, as `tech.md` asks.
- **Scope.** Ignore the `sounder-kickoff` folder. Do not create a git commit. Add no npm dependency (design "Dependencies").

## Tasks

- [x] 1. Serve Sounder under the Base_Path
  - [x] 1.1 Add the shared PWA constants
    - New `tools/pwa-constants.mjs` exporting `BASE_PATH = "/sounder/"`, `THEME = "#12100E"` and the Icon_Set table (file, size, background `transparent` or `#12100E`, manifest entry and purpose), as in design component 1 and 3
    - Append the build-log row for 1.1
    - _Requirements: 1.2, 2.2, 7.1_

  - [x] 1.2 Update `vite.config.ts`
    - `base: BASE_PATH`, `build.manifest: true`; `VitePWA` with `registerType: "prompt"`, `injectRegister: null`, `workbox.clientsClaim: true` (no `skipWaiting`), the unchanged `globPatterns`, and the manifest of design "Web_Manifest (generated)": `id`, `start_url` and `scope` from `BASE_PATH`, colours from `THEME`, the three icons including `icon-maskable-512.png` with `purpose: "maskable"`
    - Until task 9.3, nothing registers the Service_Worker; the build still emits `sw.js`
    - Append the build-log row for 1.2
    - _Requirements: 1.1, 1.2, 1.3, 3.5, 6.1, 7.1, 7.3_

  - [x] 1.3 Update `index.html`
    - Remove the manual `<link rel="manifest">`. Keep `<meta name="theme-color" content="#12100E">`. Link `/icons/icon.svg` (`image/svg+xml`), `/icons/favicon-32.png` (32 × 32) and `/icons/apple-touch-icon.png` (180 × 180), as in design component 2 and decision D7
    - Append the build-log row for 1.3
    - _Requirements: 1.4, 1.5_

  - [x] 1.4 Move the Playwright configuration and helpers to the Base_Path
    - In `playwright.config.ts`, set `use.baseURL` and `webServer[0].url` to `http://localhost:5173/sounder/`, and `webServer[1].url` and the `perf` project's `baseURL` to `http://localhost:4173/sounder/`
    - In `tests/e2e/helpers/switch.ts`, `openApp` calls `page.goto("./")`. Change `page.goto("/")` to `page.goto("./")` in `tests/e2e/welcome.spec.ts` and `tests/e2e/suggestions-perf.spec.ts`. Search `tests/e2e/` for any other root `goto` and fix it the same way
    - Append the build-log row for 1.4
    - _Requirements: 7.3, 7.4_

  - [x] 1.5 Update the switch-auditor agent URL
    - In `.kiro/agents/switch-auditor.json`, change the app URL in the prompt to `http://localhost:5173/sounder/`.
    - Append the build-log row for 1.5
    - _Requirements: 7.3_

  - [x] 1.6 Set the Node version in `package.json`
    - Change `engines.node` from `">=20"` to `"26.x"` (decision D4). Add no `.nvmrc`, `devEngines` or `volta` field. Record in the build log the local Node version and any `npm` engine warning
    - Append the build-log row for 1.6
    - _Requirements: 8.6_

- [x] 2. Checkpoint: Base_Path
  - Run `npm run check` and `npm run test:e2e`. Every existing end-to-end spec passes on the dev server at `/sounder/`. Run `npm run build` and confirm by reading `dist/index.html` and `dist/manifest.webmanifest` that every URL starts with `/sounder/` and there is one manifest link
  - Ensure all tests pass, ask the user if questions arise. Append the build-log row for 2
  - _Requirements: 1.4, 7.1, 7.3, 7.4_

- [x] 3. Vitest projects and the Perf_Test
  - [x] 3.1 Add the percentile helper
    - New `src/compose/suggest/perf-stats.ts` with `percentile(values, p)` (nearest rank: sorted copy, index `min(n - 1, floor(n × p))`; throws on an empty array or `p` outside [0, 1]) and `summarise(times)` returning `{ count, median, p99 }`. Imported only by tests
    - Append the build-log row for 3.1
    - _Requirements: 9.2, 9.3_

  - [x] 3.2 Write example tests for the percentile helper
    - New `src/compose/suggest/perf-stats.test.ts`: empty input and `p` of -0.1 and 1.1 throw; a known small array gives the expected median and p99; `summarise` counts the input
    - Append the build-log row for 3.2
    - _Requirements: 9.2_

  - [x] 3.3 Write property test for the percentile helper
    - **Property 9: Percentile is a nearest-rank order statistic**
    - **Validates: Requirements 9.2, 9.3**
    - New `src/compose/suggest/perf-stats.property.test.ts`: result is an element of the input, equals the sorted element at the nearest-rank index, is monotone in `p`, is permutation-invariant, and leaves the input unmodified
    - Append the build-log row for 3.3

  - [x] 3.4 Split Vitest into `unit` and `perf` projects and update the Perf_Test
    - In `vitest.config.ts`, define the `unit` project (today's include list plus `tools/icons/**/*.test.ts` and `tools/*.test.ts`, excluding `**/*.perf.test.ts`) and the `perf` project (`src/**/*.perf.test.ts`, `fileParallelism: false`), both `extends: true`, as in design component 14
    - In `package.json`, set `test` to `vitest run --project unit && vitest run --project perf`; `check` runs `npm run test` after `tsc --noEmit` and `eslint .`
    - In `src/compose/suggest/suggest.perf.test.ts`, keep the fixture, the 200-call warm-up, about 3,000 measured calls, the budget (median < 2 ms, p99 < 8 ms) and `retry: 2`; assert only on `summarise(times)`; replace the local percentile code with the helper; write the top comment of design component 14 (why the statistic is stable on a shared two-core runner, why the budget still means something on a fast machine, why no ratio guard is added)
    - Search the `unit` project for `performance.now`, `Date.now` and `hrtime` used in assertions; record the result in the build log
    - Append the build-log row for 3.4
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.7_

- [x] 4. Icon_Set and Icon_Generator
  - [x] 4.1 Write the PNG reader
    - New `tools/icons/png.mjs` using only `node:zlib`: read the IHDR (width, height, bit depth, colour type); for 8-bit RGB or RGBA non-interlaced images, inflate and unfilter the scanlines (filter types 0 to 4) into an RGBA buffer. Throw with a clear message on anything else
    - Append the build-log row for 4.1
    - _Requirements: 2.2, 10.2_

  - [x] 4.2 Write the Icon_Generator and generate the Icon_Set
    - New `tools/icons/generate-icons.mjs`, as in design component 3: reads `public/icons/icon.svg`, renders each Icon_Set file with Playwright Chromium (`deviceScaleFactor: 1`, data-URL `<img>`, `img.decode()`, `omitBackground` for transparent files, full-bleed `#12100E` for `icon-maskable-512.png` and `apple-touch-icon.png`), and writes `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon.png` and `favicon-32.png` to `public/icons/`
    - Exit 1 with a message naming `public/icons/icon.svg` when it is missing or cannot be decoded, and with "Run `npx playwright install chromium` first." when Chromium is missing
    - `--check` mode: generate into two temporary folders, compare SHA-256 hashes with each other and with the committed files, exit 1 on any difference
    - Add `icons` and `icons:check` scripts to `package.json`. Run `npm run icons`, then `npm run icons:check`, and record both results
    - Append the build-log row for 4.2
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8_

  - [x] 4.3 Write tests for the PNG reader and the committed Icon_Set
    - New `tools/icons/png.test.ts`: every Icon_Set file exists in `public/icons/`; the IHDR of each has the declared size; the reader decodes a small known PNG fixture into the expected RGBA bytes; an unsupported colour type throws
    - Append the build-log row for 4.3
    - _Requirements: 2.2, 2.7_

- [x] 5. PWA build check
  - [x] 5.1 Write `tools/check-pwa-build.mjs`
    - Pure exports `precacheUrls`, `offlineAssets`, `missingFromPrecache`, `checkManifest`, `checkHtmlUrls`, `checkIcon`, and a `main()` that reads `dist/` and fails with exit 1 and one line per failure for every case listed in design component 12 (manifest `start_url`, `scope`, `id` and icons; Icon_Set size, opacity and Maskable_Safe_Zone; Offline_Assets missing from the precache; `index.html` URLs outside `/sounder/` or to another origin; missing `theme-color`; any `http:` or `https:` URL in the manifest; non-relative precache entries; missing `dist/` or `dist/sw.js`; no precache entries found)
    - Uses `tools/pwa-constants.mjs` and `tools/icons/png.mjs`. Add `check:build` (`npm run build && node tools/check-pwa-build.mjs`) to `package.json`
    - Append the build-log row for 5.1
    - _Requirements: 1.2, 1.3, 1.4, 1.5, 2.2, 2.3, 2.4, 3.1, 3.6, 4.2, 7.1, 10.1, 10.2_

  - [x] 5.2 Write example tests for the build check
    - New `tools/check-pwa-build.test.ts`: `checkManifest` passes on a correct manifest and reports each failure; `checkHtmlUrls` reports a root URL outside the base and an `https://` URL; `precacheUrls` reads a fixture of Workbox output and throws on text with no entries; `checkIcon` passes on the committed maskable and apple-touch icons and fails on synthetic buffers with one transparent pixel and with one artwork pixel outside the safe zone
    - Append the build-log row for 5.2
    - _Requirements: 1.2, 1.3, 2.3, 2.4, 4.2, 10.2_

  - [x] 5.3 Write property test for the precache check
    - **Property 6: The precache check reports exactly the missing Offline_Assets**
    - **Validates: Requirements 3.1, 3.6, 10.2**
    - New `tools/check-pwa-build.property.test.ts`: file lists built from the rule patterns and near misses (`assets/x.woff`, `icons/x.jpg`, `.vite/manifest.json`, `sw.js`, `workbox-abc.js`), with random subsets in the precache
    - Append the build-log row for 5.3

- [x] 6. Checkpoint: build tools
  - Run `npm run check` (unit project, then perf project) and `npm run check:build`. Both pass. Confirm in the output that the perf project runs after the unit project
  - Ensure all tests pass, ask the user if questions arise. Append the build-log row for 6
  - _Requirements: 9.7, 10.1, 10.2_

- [x] 7. Pure runtime modules
  - [x] 7.1 Implement the PWA notes reducer
    - New `src/app/pwa-notes.ts` with `PwaNotesState`, `PwaNotesEvent`, `PwaEffect`, `initialPwaNotesState()` and `pwaNotesReduce()`, following the rule table of design component 6. Total, pure, no imports. Announcement ids increase by one
    - Append the build-log row for 7.1
    - _Requirements: 5.1, 5.2, 5.5, 5.6, 5.7, 5.9, 6.1, 6.4, 6.7, 6.9, 13.4_

  - [x] 7.2 Write example tests for the reducer
    - New `src/app/pwa-notes.test.ts`: each row of the rule table; a press already down when the note appears does not hide it on its release (D5); a second `need-refresh` makes no new announcement; `apply-requested` with the Alarm active does nothing
    - Append the build-log row for 7.2
    - _Requirements: 5.5, 5.7, 6.4, 6.9_

  - [x] 7.3 Write property test for Ready_Note visibility
    - **Property 1: Ready_Note visibility follows the model**
    - **Validates: Requirements 5.1, 5.5, 5.6, 5.7, 5.9**
    - New `src/app/pwa-notes.property.test.ts`: sequences of 0 to 60 events over the five shapes, compared with a small reference model; `store-seen` emitted exactly when the note becomes shown
    - Append the build-log row for 7.3

  - [x] 7.4 Write property test for PWA announcements
    - **Property 2: Each PWA announcement is made at most once per load**
    - **Validates: Requirements 5.2, 6.4**
    - In `src/app/pwa-notes.property.test.ts`
    - Append the build-log row for 7.4

  - [x] 7.5 Write property test for applying an update
    - **Property 3: An update is applied only by the operator, once, with the Alarm idle**
    - **Validates: Requirements 6.1, 6.7, 6.9**
    - In `src/app/pwa-notes.property.test.ts`
    - Append the build-log row for 7.5

  - [x] 7.6 Implement the seen flag store
    - New `src/state/offline-note-store.ts` with `OFFLINE_READY_SEEN_KEY = "sounder:v1:offline-ready-seen"`, `OfflineNoteStore` and `createOfflineNoteStore(storage?)`, following the `resolveStorage` pattern of `vocabulary-store.ts`: value `"1"`, anything else reads as unseen, memory fallback when storage is missing or throws. Export it from `src/state/index.ts`
    - Append the build-log row for 7.6
    - _Requirements: 5.6, 5.7, 5.9, 13.2_

  - [x] 7.7 Write example tests for the seen flag store
    - New `src/state/offline-note-store.test.ts`: key name and value; damaged value reads as unseen; throwing storage and `null` storage fall back to memory
    - Append the build-log row for 7.7
    - _Requirements: 5.6, 5.7, 5.9_

  - [x] 7.8 Implement the carry-over codec
    - New `src/app/carry-over.ts` with `CARRY_OVER_KEY = "sounder:v1:carry-over"`, `encodeCarryOver`, `decodeCarryOver` (never throws; null for anything invalid), `toComposerState` (empty tape, log timestamps rebased to `i - n`, `spokenAt` kept), `takeCarryOver` (reads, deletes, decodes) and `saveCarryOver` (never throws), as in design component 8. Imports only types from `src/compose`
    - Append the build-log row for 7.8
    - _Requirements: 6.7, 6.8, 13.3_

  - [x] 7.9 Write example tests for the carry-over codec
    - New `src/app/carry-over.test.ts`: key name; `takeCarryOver` deletes the key, including for a damaged value; throwing storage on save and on take; an unknown `v` decodes to null
    - Append the build-log row for 7.9
    - _Requirements: 6.8_

  - [x] 7.10 Write property test for the carry-over round trip
    - **Property 7: Carry-over round trip**
    - **Validates: Requirements 6.8**
    - New `src/app/carry-over.property.test.ts`: messages and texts from `fc.string()` and full-unicode strings, finite doubles for `spokenAt`
    - Append the build-log row for 7.10

  - [x] 7.11 Write property test for carry-over decoding
    - **Property 8: Carry-over decoding is total**
    - **Validates: Requirements 6.8**
    - In `src/app/carry-over.property.test.ts`: `fc.json()`, `fc.string()` and mutated valid values
    - Append the build-log row for 7.11

- [x] 8. Checkpoint: pure modules
  - Run `npm run check`. All pass
  - Ensure all tests pass, ask the user if questions arise. Append the build-log row for 8

- [x] 9. PWA_Status controller and adapter
  - [x] 9.1 Implement the PWA_Status controller
    - New `src/app/pwa-status.ts` with `PwaListeners`, `PwaAdapter`, `PwaStatusDeps`, `PwaStatus`, `PwaSnapshot` and `createPwaStatus(deps)`, as in design component 5: maps adapter callbacks and hub `down` and `up` to reducer events, performs effects in order (`store-seen` calls `markSeen`; `apply-update` calls `saveCarryOver` then `applyUpdate`), publishes the snapshot through `subscribe` and `getSnapshot`. A null adapter does nothing. The hub subscription is passive: no `preventDefault`, no focus change
    - Append the build-log row for 9.1
    - _Requirements: 5.3, 5.4, 6.1, 6.7, 6.9, 13.2, 13.3, 13.4_

  - [x] 9.2 Write example tests for the PWA_Status controller
    - New `src/app/pwa-status.test.ts` with a fake adapter and a fake hub: `markSeen` called once; `saveCarryOver` called before `applyUpdate`; `requestUpdate` refused while `isAlarmActive()` is true; `onRegisterError` sets `registration` to `"failed"` with no note; `stop` unsubscribes from the hub; a null adapter never fires anything
    - Append the build-log row for 9.2
    - _Requirements: 5.6, 6.7, 6.9, 13.2_

  - [x] 9.3 Write the `virtual:pwa-register` adapter
    - New `src/app/pwa-env.d.ts` with `/// <reference types="vite-plugin-pwa/vanillajs" />` (no `compilerOptions.types` change). New `src/app/pwa-register.ts` with `createRegisterSwAdapter()` calling `registerSW({ immediate: false, onOfflineReady, onNeedRefresh, onRegisterError })`, as in design component 4. Confirm the `registerSW` options in the current vite-plugin-pwa docs first. Only `main.tsx` imports this module (task 11.1)
    - Append the build-log row for 9.3
    - _Requirements: 6.1, 13.2_

- [x] 10. Ready_Note and Update_Item UI
  - [x] 10.1 Implement the Ready_Note
    - New `src/ui/shared/ReadyNote.tsx` (`ReadyNote({ visible })`) rendering `<p className="ready-note" data-testid="ready-note">Ready offline</p>` or nothing, with no role, no live attribute, no tab stop and no handler. Styles in a new `src/ui/shared/ready-note.css`, using tokens from `src/ui/theme.css` only: fixed at the top inline-end corner within the header band, `pointer-events: none`, `--ink-raised` background, `--paper` text, 1 px `--rule` border, no transition
    - Document its switch path in a comment: none; information only, gone on the release of the next press
    - Append the build-log row for 10.1
    - _Requirements: 5.1, 5.3, 5.8_

  - [x] 10.2 Write example tests for the Ready_Note
    - New `src/ui/shared/ReadyNote.test.tsx`: text "Ready offline" when visible; nothing when hidden; no role, no `aria-live`, not focusable
    - Append the build-log row for 10.2
    - _Requirements: 5.1, 5.3_

  - [x] 10.3 Add `updateMenuItems` to the menu registry
    - In `src/ui/compose/menu-registry.ts`, export `updateMenuItems(applyUpdate)` returning the one Update_Item: id `update`, label "Update ready", `order: 950`, confirmation `{ confirmLabel: "Update now", cancelLabel: "Cancel" }`, action calling `applyUpdate` (decision D1)
    - Append the build-log row for 10.3
    - _Requirements: 6.2, 6.6, 6.10_

  - [x] 10.4 Write property test for Update_Item placement
    - **Property 5: The Update_Item sits after Alarm and before Close, and only while an update waits**
    - **Validates: Requirements 6.2, 6.3**
    - In the existing `src/ui/compose/menu-registry.property.test.ts`: zero to three suggestion views and any `updateWaiting`, built with the App's registry
    - Append the build-log row for 10.4

  - [x] 10.5 Read dynamic menu items at menu open
    - In `src/ui/compose/compose-controller.ts`, add the optional `dynamicMenuItems?: () => readonly MenuItem[]` to `ComposeControllerDeps` and merge it at menu open between the registry and the suggestion items. With no `dynamicMenuItems`, the menu is unchanged. The list stays frozen while the menu is open (D12)
    - Append the build-log row for 10.5
    - _Requirements: 6.2, 6.3, 6.5_

  - [x] 10.6 Write example tests for the Update_Item flow
    - In `src/ui/compose/compose-controller.test.ts`: `dynamicMenuItems` is read at each menu open and not while open; holding "Update ready" shows "Cancel" highlighted first and "Update now" second; Cancel and a long hold return to the list with the item still present and the Message unchanged; "Update now" calls the action once. In `src/ui/compose/ActionMenu.test.tsx`: "Update ready" renders as a text label
    - Append the build-log row for 10.6
    - _Requirements: 6.2, 6.3, 6.5, 6.6, 6.8, 6.10_

- [x] 11. Wire the PWA into the App shell
  - [x] 11.1 Wire services, App and main
    - `src/app/services.ts`: `createServices(options?: { pwa?: PwaAdapter })` builds the seen store, `createSession(takeCarryOver(<safe sessionStorage>))` and `createPwaStatus` with `alarm.screenHub`, `isAlarmActive` and `saveCarryOver(<safe sessionStorage>, session.getComposer())`; `AppServices` gains `pwa`. Keep `getServices` passing the options through
    - `src/app/App.tsx`: start and stop `pwa` in the effect that starts the alarm, after `alarm.start()`; render `<ReadyNote>` outside `.app__screen` and a second `<LiveRegion>` for the PWA announcement; set `data-offline-ready` on `.app__screen`; pass `dynamicMenuItems: () => snapshot.updateWaiting ? updateMenuItems(pwa.requestUpdate) : []` to the Compose controller
    - `src/app/main.tsx`: `getServices({ pwa: createRegisterSwAdapter() })`
    - Check the layering table of design "Layering": `ui` imports nothing from `app`
    - Append the build-log row for 11.1
    - _Requirements: 3.5, 5.1, 5.2, 5.3, 5.8, 6.1, 6.2, 6.4, 6.5, 6.7, 6.8, 11.1, 13.3_

  - [x] 11.2 Write App-level tests with a fake adapter
    - In `src/app/App.test.tsx`: `offline-ready` shows the note and announces "Ready offline" once; the next press release hides it; focus and the Compose snapshot are unchanged; with the seen flag stored, no note; `need-refresh` with the menu open leaves the screen, menu and highlight unchanged and announces "Update ready in the menu"; the next menu open has "Update ready" between "Alarm" and "Close"; confirming "Update now" saves the carry-over and calls `applyUpdate`; a carry-over in a fake `sessionStorage` appears as the Message and log at start
    - Append the build-log row for 11.2
    - _Requirements: 5.1, 5.2, 5.3, 5.5, 5.7, 6.2, 6.4, 6.5, 6.7, 6.8_

  - [x] 11.3 Write property test for unchanged press processing
    - **Property 4: The PWA status does not change how presses are processed**
    - **Validates: Requirements 5.3, 5.4, 6.5**
    - New `src/app/pwa-status.property.test.ts`, using the Compose test rig and press arbitraries from `src/ui/compose/test-helpers.ts` or `src/compose/test-helpers.ts`, a fake hub and a fake adapter that fires its callbacks at a generated index
    - Append the build-log row for 11.3

- [x] 12. Checkpoint: runtime wiring
  - Run `npm run check` and `npm run check:build`. Both pass. Confirm the initial JavaScript stays under the bundle budget and that the `workbox-window` code is a separate lazy chunk that is in the precache
  - Ensure all tests pass, ask the user if questions arise. Append the build-log row for 12
  - _Requirements: 3.1, 3.6, 10.2_

- [x] 13. End-to-end tests against the Preview_Server
  - [x] 13.1 Add the preview target and the `offline` project
    - In `playwright.config.ts`: `E2E_TARGET=preview` points `chromium` and `mobile-chrome` at `http://localhost:4173/sounder/` with `serviceWorkers: "block"`; a new `offline` project (Desktop Chrome, always the preview, service workers allowed) matches `offline.spec.ts`, `deploy-paths.spec.ts`, `ready-note.spec.ts` and `update.spec.ts`; those specs are excluded from the other projects; `perf` depends on the other projects so it runs last; the preview web server starts whenever a project needs it
    - Add `test:e2e:preview` (`E2E_TARGET=preview playwright test`) to `package.json`
    - In `tests/e2e/helpers/switch.ts`, move the "pause a little after now" loop of `openApp` into an exported `pauseClock(page)` that `openApp` calls
    - Append the build-log row for 13.1
    - _Requirements: 7.4, 10.3, 10.4, 10.5_

  - [x] 13.2 Write the Offline_Test
    - New `tests/e2e/offline.spec.ts`, following design component 15: record every context request and failed request; `page.goto("./")` in real time; wait for `navigator.serviceWorker.controller` and `data-offline-ready="true"`; `context.setOffline(true)`; install the fake clock, `page.reload()`, `pauseClock(page)`; wake with one Space press and key "E" with `keyLetters`; assert the Message shows "E"; assert the navigation, at least one `.woff2` font and the `word-list-*.js` chunk have `response.fromServiceWorker()` true; assert every request's origin is `http://localhost:4173` and none failed
    - Operate Sounder only with Space keydown and keyup
    - Append the build-log row for 13.2
    - _Requirements: 3.2, 3.3, 3.4, 4.1, 4.3, 10.4, 11.1, 11.2, 11.3, 11.4, 11.5_

  - [x] 13.3 Write the deploy-path test
    - New `tests/e2e/deploy-paths.spec.ts`: load `./` on the preview, wait for the Welcome heading and the worker registration, assert no failed request and no response with status 400 or above, and that the manifest link resolves to `/sounder/manifest.webmanifest`
    - Append the build-log row for 13.3
    - _Requirements: 1.4, 7.1, 7.2_

  - [x] 13.4 Write the Ready_Note end-to-end test
    - New `tests/e2e/ready-note.spec.ts` at 360 × 640: on a fresh context the note shows "Ready offline" and the live region says "Ready offline"; the Message, log and key bounding boxes with the note visible equal those after it hides, and the note's box intersects none of them; the release of the next press hides it; after a reload it does not show again
    - Append the build-log row for 13.4
    - _Requirements: 5.1, 5.2, 5.5, 5.7, 5.8_

  - [x] 13.5 Write the Update_Item end-to-end test
    - New `tests/e2e/update.spec.ts`, following design component 15: load the build, then serve a changed `sw.js` (one byte appended) through `context.route` on `**/sounder/sw.js`; assert the "Update ready in the menu" announcement; key a letter; long hold, `scanTo("Update ready")`, hold; check "Cancel" is highlighted first; cancel, re-open, confirm "Update now"; assert one reload and that the Message keyed before it is still shown
    - If routing the worker script does not work, replace it with a small same-origin static server that switches between two build folders. Only if neither works, skip the test with that reason, record it in the build log, and list it in the final summary. Add no test flag to production code
    - Append the build-log row for 13.5
    - _Requirements: 6.2, 6.4, 6.6, 6.7, 6.8_

  - [x] 13.6 Run the switch-only flows against the Preview_Server
    - Run `npm run test:e2e:preview` and fix any failure in the code, not the tests. Record the pass counts for both targets in the build log
    - Append the build-log row for 13.6
    - _Requirements: 7.4, 10.3_

- [x] 14. Checkpoint: end-to-end
  - Run `npm run check`, `npm run check:build` and `npm run test:e2e` (which includes the `offline` project). All pass
  - Ensure all tests pass, ask the user if questions arise. Append the build-log row for 14
  - _Requirements: 10.5_

- [x] 15. Deploy_Workflow
  - [x] 15.1 Write `.github/workflows/deploy.yml`
    - As in design component 13: triggers `push` to `main` and `workflow_dispatch`; workflow `permissions: contents: read`; `concurrency: { group: pages, cancel-in-progress: false }`; build job with `actions/checkout@v7`, `actions/setup-node@v7` (`node-version-file: package.json`, `cache: npm`), `npm ci`, `npm run check`, `npm run check:build`, `actions/upload-pages-artifact@v5` with `path: dist`; deploy job with `needs: build`, `pages: write` and `id-token: write`, environment `github-pages`, `actions/configure-pages@v6` and `actions/deploy-pages@v5`; header comment with the one-time Pages setting (D11)
    - Re-confirm each action's current major version from its documentation before writing, and record the versions in the build log. Review the file against every criterion of Requirement 8 and record the result
    - Append the build-log row for 15.1
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7, 8.8_

  - [x] 15.2 Write `.github/workflows/perf-soak.yml`
    - `workflow_dispatch` only, `permissions: contents: read`, same checkout and setup-node steps, `npm ci`, then `npm run check` 20 times in a shell loop that stops at the first failure
    - Append the build-log row for 15.2
    - _Requirements: 9.6_

- [x] 16. README
  - [x] 16.1 Rewrite `README.md`
    - Write from the repository, in the section order of Requirement 12.1, covering every row of the claims table in design component 16: screenshots from `docs/screenshots/` with labelled placeholders for Phrases, Alarm, Ready_Note and Update_Item; the live link; the first minute; available and planned features (Learn, Settings, About, blink input, ghost operator, sentence expansion as planned, blink never as a working switch); controls and the Action_Menu order; running locally at `http://localhost:5173/sounder/` and the one-time Pages setting; testing, including `test:e2e:preview` and `check:build`; structure; storage keys; offline use, the Ready_Note and the Update_Item; "How Kiro built Sounder" (Kiro CLI `kiro-cli chat` in headless sessions, spec mode then default mode in the same session; every spec, steering file, hook with its trigger, the `switch-auditor` agent only, and the `context7` and `playwright` MCP servers; the `*.property.test.ts` count recounted now and two build-log findings named by task); the medical disclaimer; the MIT licence with links to `LICENSE` and `NOTICE.md`
    - No "agentic IDE" and no "generated and reviewed inside Kiro"
    - Append the build-log row for 16.1
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5, 12.6, 12.7, 12.8, 12.9, 12.10, 12.11_

  - [x] 16.2 Check every README claim against the repository
    - With searches: every backticked `npm run` command exists in `package.json`; every path exists; every spec, steering file, hook, agent and MCP server named exists, and none is missing; the property-test count and storage keys match a recount and a grep of `sounder:v1:`; the forbidden phrases are absent. Fix any mismatch and record the check list in the build log
    - Append the build-log row for 16.2
    - _Requirements: 12.6, 12.8, 12.9_

- [x] 17. Final checkpoint: full suite and summary
  - Run `npm run check`, `npm run check:build` and `npm run test:e2e`. All three pass; fix code, not tests. Record the test counts, the property-test file count and the initial JavaScript size
  - Ensure all tests pass, ask the user if questions arise
  - Append the build-log row for 17, then write a short summary listing what is uncertain or unverified, including at least:
    - The default decisions D1 to D14 of design.md, each still open for the user to confirm
    - The `code-reviewer` agent, which does not exist in `.kiro/agents/` and is not mentioned in the README (D2)
    - `engines.node` set to `"26.x"` while the local machine runs Node 24 (D4), and any engine warning seen
    - Requirement 9.6 (20 consecutive passes on the CI_Runner), which can only be verified by running `perf-soak.yml` after a push
    - The first real deploy, the Pages "Source: GitHub Actions" setting, and the manual install and update check on a phone
    - Whether `update.spec.ts` used `context.route`, the static-server fallback, or was skipped
  - Do not commit

## Notes

- No test sub-task is marked optional, following the convention of the other specs in this repository (for example `.kiro/specs/phrases-and-alarm/tasks.md`). Every sub-task is implemented.
- Each property test task names its property from design.md and the requirements it validates, and sits in the same task as the code it tests.
- Requirements 1, 7, 8, 10 and 12 are configuration, workflow and documentation; they are covered by the build check, end-to-end tests and review steps rather than properties.
- `.config.kiro` already exists in this folder and is left unchanged.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.3", "1.4", "1.5", "1.6"] },
    { "id": 1, "tasks": ["1.2"] },
    { "id": 2, "tasks": ["2"] },
    { "id": 3, "tasks": ["3.1", "4.1"] },
    { "id": 4, "tasks": ["3.2", "3.3", "4.2"] },
    { "id": 5, "tasks": ["3.4"] },
    { "id": 6, "tasks": ["4.3", "5.1"] },
    { "id": 7, "tasks": ["5.2", "5.3"] },
    { "id": 8, "tasks": ["6"] },
    { "id": 9, "tasks": ["7.1", "7.6", "7.8"] },
    { "id": 10, "tasks": ["7.2", "7.3", "7.7", "7.9", "7.10"] },
    { "id": 11, "tasks": ["7.4", "7.11"] },
    { "id": 12, "tasks": ["7.5"] },
    { "id": 13, "tasks": ["8"] },
    { "id": 14, "tasks": ["9.1", "10.1", "10.3", "10.5"] },
    { "id": 15, "tasks": ["9.2", "9.3", "10.2", "10.4", "10.6"] },
    { "id": 16, "tasks": ["11.1"] },
    { "id": 17, "tasks": ["11.2", "11.3"] },
    { "id": 18, "tasks": ["12"] },
    { "id": 19, "tasks": ["13.1"] },
    { "id": 20, "tasks": ["13.2", "13.3", "13.4", "13.5"] },
    { "id": 21, "tasks": ["13.6"] },
    { "id": 22, "tasks": ["14"] },
    { "id": 23, "tasks": ["15.1", "15.2"] },
    { "id": 24, "tasks": ["16.1"] },
    { "id": 25, "tasks": ["16.2"] },
    { "id": 26, "tasks": ["17"] }
  ]
}
```
