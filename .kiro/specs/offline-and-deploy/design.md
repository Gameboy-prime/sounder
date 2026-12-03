# Design Document: offline-and-deploy

## Overview

This design makes Sounder an installable, offline-first PWA served from `https://gameboy-prime.github.io/sounder/`, adds a GitHub Actions deploy, steadies the one wall-clock test, and plans the README rewrite. It follows `requirements.md` (Requirements 1 to 13) and the workspace facts F1 to F15 recorded there.

The work falls into five parts:

1. **Build configuration.** `vite.config.ts` gets `base: "/sounder/"`, `registerType: "prompt"`, manual registration, an explicit `start_url`, `scope` and `id`, the maskable icon, and `clientsClaim`. `index.html` loses its duplicate manifest link and gains the new icon links.
2. **Runtime PWA status.** One module in `src/app/` imports `virtual:pwa-register`. It feeds a pure reducer that decides when the Ready_Note shows and hides, when the Update_Item exists, and when an update may be applied. The UI renders the reducer's snapshot and does nothing else.
3. **Icons and build checks.** A Node script renders the Icon_Set from `public/icons/icon.svg` with the Playwright Chromium that is already installed for the end-to-end tests. A second script, run by `npm run check:build`, checks the manifest, the icons and the precache in `dist/`.
4. **CI and tests.** `.github/workflows/deploy.yml` checks, builds and deploys. The Perf_Test runs in its own sequential Vitest project after the unit tests. Playwright gains a base-path-aware configuration, a preview target, and an `offline` project that holds the Offline_Test.
5. **README.** A rewrite against a checklist of claims, each checked against the repository.

No new npm dependency is added. One existing transitive dependency, `workbox-window` 7.4.1 (MIT), starts to ship to the browser as a lazily loaded chunk; the justification is in "Dependencies" below.

### Research findings

All versions were checked on the day of writing through the docs MCP server (context7), the GitHub releases API and the installed packages.

| Item | Finding | Source |
|---|---|---|
| vite-plugin-pwa | Installed 2.0.0, with `workbox-build` 7.4.1 and `workbox-window` 7.4.1. With `registerType: "prompt"` the app must import `virtual:pwa-register` and call `registerSW({ onNeedRefresh, onOfflineReady })`. Calling the returned `updateSW()` posts `SKIP_WAITING` to the waiting worker; the page reloads once, when the new worker takes control (`controlling` with `isUpdate`). `onOfflineReady` fires when the first worker is installed (`installed` with `isUpdate` false). | [vite-pwa docs, frameworks/index.md](https://github.com/vite-pwa/docs/blob/main/frameworks/index.md); `node_modules/vite-plugin-pwa/dist/client/build/register.js` |
| `useRegisterSW` | `virtual:pwa-register/react` exposes `useRegisterSW()` returning `needRefresh`, `offlineReady` and `updateServiceWorker`. Not used here, because a hook would put the registration inside a component; the plain `registerSW` keeps it in `src/app/` behind an interface. | [vite-pwa docs, frameworks/react.md](https://github.com/vite-pwa/docs/blob/main/frameworks/react.md) |
| `injectRegister` | `auto` (the default) does nothing when a virtual module is imported; `null` means manual. Today no virtual module is imported, so the plugin injects `registerSW.js` (F1). | [vite-pwa docs, guide/register-service-worker.md](https://github.com/vite-pwa/docs/blob/main/guide/register-service-worker.md) |
| Scope | The plugin derives the manifest `scope` and the worker scope from Vite's `base`. This design also sets `start_url`, `scope` and `id` explicitly, so the build check can compare them with one constant. | [vite-pwa docs, guide/pwa-minimal-requirements.md](https://github.com/vite-pwa/docs/blob/main/guide/pwa-minimal-requirements.md) |
| `globPatterns` | Replaces the default `**/*.{js,css,html}` entirely, so it must list every type. The current value `**/*.{js,css,html,ico,png,svg,woff2}` already does. The plugin adds `manifest.webmanifest` and the manifest icons to the precache by itself (`includeManifestIcons` defaults to true). `includeAssets` is only needed for public files that no glob matches; none remain. | [vite-pwa docs, guide/static-assets.md](https://github.com/vite-pwa/docs/blob/main/guide/static-assets.md) |
| Maskable icons | The docs recommend a separate icon with `purpose: "maskable"` rather than one icon marked `"any maskable"`. | [vite-pwa docs, guide/pwa-minimal-requirements.md](https://github.com/vite-pwa/docs/blob/main/guide/pwa-minimal-requirements.md) |
| `cleanupOutdatedCaches` | Defaults to true in the installed plugin (`dist/index.js`), so old precaches are removed when a new worker activates. | installed package |
| Vite `base` | Asset references in `.html` files, CSS `url()` and JS-imported assets are rewritten to the base during build. `import.meta.env.BASE_URL` holds the base, and `%BASE_URL%` works in HTML. | [Vite 8 docs, guide/build.md](https://github.com/vitejs/vite/blob/v8.3.5/docs/guide/build.md), [env-and-mode.md](https://github.com/vitejs/vite/blob/v8.3.5/docs/guide/env-and-mode.md) |
| Vitest projects | `test.projects` with inline projects, `fileParallelism: false` for a sequential project, and `--project <name>` on the CLI. | [Vitest 5 docs, recipes/parallel-sequential.md](https://github.com/vitest-dev/vitest/blob/v5.0.3/docs/guide/recipes/parallel-sequential.md) |
| `actions/checkout` | Latest v7.0.1 (2026-07-20). Use `@v7`. | GitHub releases API |
| `actions/setup-node` | Latest v7.2.0 (2026-12-02). Use `@v7`. With `node-version-file: package.json` it reads, in order, `volta.node`, `devEngines.runtime` (entry named `node`), `engines.node`, then `volta.extends`. A range such as `">=20"` is resolved to the newest matching release. `cache: npm` keys on `package-lock.json`. | [setup-node docs/advanced-usage.md](https://github.com/actions/setup-node/blob/main/docs/advanced-usage.md), README |
| `actions/configure-pages` | Latest v6.0.0 (2026-03-25, Node 24 runtime). Use `@v6`. | GitHub releases API |
| `actions/upload-pages-artifact` | Latest v5.0.0 (2026-04-10, uses `upload-artifact` v7). Use `@v5`. Default artifact name `github-pages`. | GitHub releases API |
| `actions/deploy-pages` | Latest v5.0.1 (2026-09-01). Use `@v5`. The deploy job needs `pages: write` and `id-token: write` and should target the `github-pages` environment. A failed or skipped deploy leaves the current site live. | [deploy-pages README](https://github.com/actions/deploy-pages/blob/main/README.md), GitHub releases API |
| Node.js | Node 26 ("Lithium") became Active LTS on 2026-10-28; Node 24 moved to Maintenance on 2026-10-20. The workspace machine runs Node 24.22.3. | [nodejs/Release schedule.json](https://github.com/nodejs/Release/blob/main/schedule.json) |
| Icon rasteriser | `sharp`, `@resvg/resvg-js` and `canvas` are not installed. `@playwright/test` 1.65.1 and its Chromium build 1255 are installed. | `node_modules`, `~/Library/Caches/ms-playwright` |
| Current Perf_Test numbers | On this 8-core machine: median 0.001 ms, p99 0.12 ms alone and 0.26 ms inside the full parallel run (3,000 calls). `docs/build-log.md` records an earlier p99 of 8.0 to 11.1 ms in full parallel runs before the learned-word binary search was added. | local run, build log |

### Decisions on the open questions

Each decision is a default, chosen so the user did not have to stop for review. Each names what to change to revisit it.

| # | Open question | Decision | To revisit |
|---|---|---|---|
| D1 | "More menu" (F5) | The Update_Item goes in the Compose Action_Menu with `order: 950`, after Alarm (900) and before Close (1000). | Change the `order` in `updateMenuItems`. |
| D2 | `code-reviewer` agent (F10) | The README lists only `switch-auditor`, the one agent in `.kiro/agents/`. It says nothing about a `code-reviewer` agent. Adding one is outside this spec. | Commit an agent file, then add one README line. |
| D3 | Ghost operator (F11) | The README lists the ghost operator under "Planned". The empty `tools/ghost-operator/` folder stays, because `structure.md` names it. | Delete the folder and the README line together. |
| D4 | Node version (F6) | `engines.node` becomes `"26.x"`, the current Active LTS, as `tech.md` asks ("Use the current Node LTS"). CI reads it with `node-version-file: package.json`. No `.nvmrc`, `devEngines` or `volta` field is added, so `package.json` `engines` is the only source. The workspace machine runs 24.22.3; `engines` is advisory for npm, so local work continues with a warning until the maintainer installs 26. | Change the one string, for example to `"24.x"`. |
| D5 | Ready_Note lifetime | The note stays until the release of the first press that begins after it appears. The press is still processed normally. | The reducer's `switch-up` rule. |
| D6 | What an update costs | Message and log survive the update reload. Just before the update is applied, the App writes them to `sessionStorage` under `sounder:v1:carry-over`; on the next start it reads that key once and deletes it. `sessionStorage` is used rather than `localStorage` so the words never outlive the tab. If storage is unavailable, the update still proceeds and the Message and log are lost; the confirmation title stays "Update ready?". | Drop the carry-over module and change the confirm labels to say the message will be cleared. |
| D7 | Favicon format | `public/icons/icon.svg` stays the primary favicon (`type="image/svg+xml"`), with a 32 × 32 PNG fallback `public/icons/favicon-32.png` for browsers without SVG favicons. No ICO: every target browser reads PNG favicons, and a `<link rel="icon">` stops browsers asking for `/favicon.ico`. | Add an ICO only if a target browser needs it. |
| D8 | Dev server path | The dev server and the preview both serve `/sounder/`. Every hard-coded URL is listed under "Base path changes". | — |
| D9 | Perf_Test method | The measurement method stays: per-call `performance.now()` deltas, a 200-call warm-up, nearest-rank median and 99th percentile over about 3,000 calls, budget median < 2 ms and p99 < 8 ms. What changes is where it runs: a separate Vitest project with `fileParallelism: false`, started after the unit project finishes, so it never shares the two CPU cores with other test files. The percentile helper moves to a tested module. Because the method is unchanged, Requirement 9.4 (the ten-times slowdown guard) does not apply; see "Perf_Test" for why no ratio guard is added. | Add a ratio guard if the 20-run soak ever fails. |
| D10 | Code style (F15) | "Conventions" and "Testing rules" in `tech.md` apply. | — |
| D11 | GitHub Pages setting | One manual step: set the repository's Pages source to "GitHub Actions". The README "Running locally" section and the workflow header comment both say so. | — |
| D12 | Update item while the menu is open | The Action_Menu freezes its item list when it opens (existing behaviour for suggestions). An update that becomes ready while the menu is open appears the next time the menu opens; the announcement "Update ready in the menu" still plays at once. This keeps the highlighted item and the list stable under the operator (Requirement 6.5). | — |
| D13 | Update checks | No periodic update polling. The browser checks for a new worker on each navigation, which is enough for an app that is reopened daily, and it adds no timer and no extra request. | Add `onRegisteredSW` polling with an injected scheduler. |
| D14 | Font formats in the precache | Only `.woff2` files are precached. Every target browser (current Chrome, Edge, Safari, Firefox) picks the `woff2` source in the `@fontsource` CSS, so the `.woff` fallbacks are never requested. The build check enforces that every `.woff2` file in `dist/assets/` is precached. | Add `woff` to `globPatterns` (about 208 kB more). |

## Architecture

### Runtime

```mermaid
flowchart LR
  subgraph browser[Browser]
    SW[Service_Worker<br/>Workbox generateSW<br/>scope /sounder/]
    WB[workbox-window<br/>lazy chunk]
  end
  subgraph app[src/app]
    REG[pwa-register.ts<br/>imports virtual:pwa-register]
    PS[pwa-status.ts<br/>PwaStatus controller]
    RED[pwa-notes.ts<br/>pure reducer]
    CO[carry-over.ts<br/>encode / decode]
    APP[App.tsx]
  end
  subgraph state[src/state]
    SEEN[offline-note-store.ts<br/>sounder:v1:offline-ready-seen]
  end
  subgraph ui[src/ui]
    NOTE[shared/ReadyNote.tsx]
    MENU[compose/menu-registry.ts<br/>updateMenuItems]
    CC[compose/compose-controller.ts<br/>dynamicMenuItems at menu open]
    LR[shared/LiveRegion.tsx]
  end
  SW <--> WB
  WB --> REG
  REG -- PwaAdapter --> PS
  PS --> RED
  PS --> SEEN
  PS --> CO
  APP --> PS
  APP --> NOTE
  APP --> LR
  APP -- "() => update items" --> CC
  CC --> MENU
  HUB[alarm.screenHub] -- down / up --> PS
```

- `src/app/pwa-register.ts` is the only module that imports `virtual:pwa-register`. It is imported only by `main.tsx`, so Vitest (which has no PWA plugin and cannot resolve the virtual module) never loads it.
- `src/app/pwa-status.ts` adapts the `PwaAdapter` callbacks and the screen hub's switch events into reducer events, runs the reducer, performs its effects (store the seen flag, save the carry-over, apply the update) and publishes a snapshot with `subscribe` and `getSnapshot` for `useSyncExternalStore`.
- `src/app/pwa-notes.ts` is a pure reducer. No clock, no timer, no DOM.
- The UI renders the snapshot. `ReadyNote` and the Update_Item hold no logic.

### Layering

`app` sits above everything, so `src/app/*` may import `ui`, `state`, `compose` and `input`. The new modules respect the arrows in `structure.md`:

| Module | Imports | Imported by |
|---|---|---|
| `src/app/pwa-register.ts` | `virtual:pwa-register`, `./pwa-status` (types) | `src/app/main.tsx` |
| `src/app/pwa-status.ts` | `./pwa-notes`, `./carry-over`, `../state` (types), `../ui/shared/screen-hub` (types) | `src/app/services.ts`, `src/app/App.tsx` |
| `src/app/pwa-notes.ts` | nothing | `pwa-status.ts`, tests |
| `src/app/carry-over.ts` | `../compose` (types only) | `services.ts`, `pwa-status.ts` |
| `src/state/offline-note-store.ts` | nothing | `services.ts` |
| `src/ui/shared/ReadyNote.tsx` | nothing | `App.tsx` |
| `src/ui/compose/menu-registry.ts` (`updateMenuItems`) | existing imports | `App.tsx` |

`ui` never imports `app`. The Update_Item's action is a closure passed in from `App.tsx`, so `menu-registry.ts` does not know about service workers.

### Time

No new code calls `Date.now()`, `performance.now()` or `setTimeout`. The Ready_Note hides on a switch event, not a timer. The only clock reads are in the Perf_Test (tests may read `performance.now()`, as the existing file notes), in the icon generator (a Node tool, not app code) and in Playwright's fake clock.

### Build and deploy

```mermaid
flowchart TD
  push[push to main / workflow_dispatch] --> build
  subgraph build[job: build · permissions contents: read]
    co[actions/checkout@v7] --> sn[actions/setup-node@v7<br/>node-version-file: package.json<br/>cache: npm]
    sn --> ci[npm ci] --> chk[npm run check<br/>typecheck, lint, unit project, perf project]
    chk --> cb[npm run check:build<br/>vite build, bundle budget, PWA build check]
    cb --> up[actions/upload-pages-artifact@v5<br/>path: dist]
  end
  build --> deploy
  subgraph deploy[job: deploy · pages: write, id-token: write · environment github-pages]
    cp[actions/configure-pages@v6] --> dp[actions/deploy-pages@v5]
  end
```

Every step runs only if the previous step succeeded (GitHub Actions' default), and `deploy` runs only if `build` succeeded, so a failure anywhere leaves the previous deployment live (Requirement 8.8).

`configure-pages` runs in the deploy job, not the build job. It calls the Pages API, which needs Pages permission; putting it in the build job would mean granting `pages` there and break Requirement 8.5. It produces nothing the build needs, because `base` is fixed in `vite.config.ts`.

## Components and Interfaces

### 1. Vite and PWA configuration (`vite.config.ts`)

```ts
import { BASE_PATH, THEME } from "./tools/pwa-constants.mjs";

defineConfig({
  base: BASE_PATH,
  build: { manifest: true },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: "prompt",
      injectRegister: null,              // registration is done by src/app/pwa-register.ts
      workbox: {
        globPatterns: ["**/*.{js,css,html,ico,png,svg,woff2}"],
        clientsClaim: true,              // first install controls the open page, so it works offline without a reload
        // skipWaiting stays false: an update waits for the operator (Requirement 6.1)
      },
      manifest: {
        id: BASE_PATH,
        name: "Sounder",
        short_name: "Sounder",
        description: "...unchanged...",
        start_url: BASE_PATH,
        scope: BASE_PATH,
        theme_color: THEME,
        background_color: THEME,
        display: "standalone",
        orientation: "portrait-primary",
        icons: [
          { src: "icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icons/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
    }),
  ],
});
```

- The base lives in one place. A small module `tools/pwa-constants.mjs` exports `BASE_PATH = "/sounder/"`, `THEME = "#12100E"` and the Icon_Set table; `vite.config.ts`, the icon generator and the build check import it. (`vite.config.ts` may import an `.mjs` file; Vite bundles the config.)
- `clientsClaim: true` is safe with prompt mode. It only claims pages that have no controller, which happens on first install. A waiting update still waits until `SKIP_WAITING`.
- Icon `src` values are relative, so they resolve against the manifest URL `/sounder/manifest.webmanifest`.

### 2. `index.html`

```html
<meta name="theme-color" content="#12100E" />
<link rel="icon" type="image/svg+xml" href="/icons/icon.svg" />
<link rel="icon" type="image/png" sizes="32x32" href="/icons/favicon-32.png" />
<link rel="apple-touch-icon" sizes="180x180" href="/icons/apple-touch-icon.png" />
<!-- no manual manifest link: vite-plugin-pwa injects one with the base -->
```

- The manual `<link rel="manifest">` is removed. Today `dist/index.html` has two manifest links, the manual one and the injected one.
- Root-absolute `/icons/...` hrefs are rewritten with the base by Vite's HTML transform. The build check (component 8) fails if any `href` or `src` in `dist/index.html` does not start with `/sounder/`. If a future Vite stops rewriting a tag, the fix is `%BASE_URL%icons/...`.
- The theme-color meta element stays (Requirement 1.5).

### 3. Icon_Set and Icon_Generator (`tools/icons/generate-icons.mjs`)

Icon_Set, all in `public/icons/` and committed (Requirement 2.7):

| File | Size | Background | Use |
|---|---|---|---|
| `icon-192.png` | 192 × 192 | transparent corners, as in the SVG | manifest, `any` |
| `icon-512.png` | 512 × 512 | transparent corners | manifest, `any` (replaces today's 64 × 64 file, F3) |
| `icon-maskable-512.png` | 512 × 512 | opaque `#12100E`, full bleed | manifest, `maskable` |
| `apple-touch-icon.png` | 180 × 180 | opaque `#12100E`, full bleed | iOS home screen |
| `favicon-32.png` | 32 × 32 | transparent corners | favicon fallback |
| `icon.svg` | source | — | primary favicon |

Rendering:

1. Read `public/icons/icon.svg`. If it is missing, exit 1 with `generate-icons: public/icons/icon.svg is missing.`
2. Launch Playwright Chromium headless (`chromium.launch()` from `@playwright/test`) with `deviceScaleFactor: 1`.
3. For each file, set the viewport to the target size and `setContent` a page whose body has zero margin, a background of `transparent` or `#12100E`, and one `<img>` with the SVG as a `data:image/svg+xml;base64,...` URL at `width` × `height` equal to the size. Await `img.decode()`. If decoding fails, exit 1 with `generate-icons: public/icons/icon.svg could not be parsed as SVG.` (Requirement 2.8).
4. `page.screenshot({ type: "png", omitBackground: <transparent>, clip: { x: 0, y: 0, width, height } })`, then write the bytes.

The maskable and apple-touch icons draw the unchanged SVG over a full-bleed `#12100E` background, so the SVG's transparent rounded corners become the same ink colour and every pixel is opaque (Requirements 2.3, 2.4). The artwork already sits inside the Maskable_Safe_Zone: in the 64-unit view box the farthest artwork point from the centre (32, 32) is the dot's left edge at (14, 32 ± 6), at most 18.97 units away, against a safe-zone radius of 0.4 × 64 = 25.6 units. No scaling is needed, and a check enforces it (component 8).

Determinism (Requirement 2.5): the page has no animation, no text and no time-dependent content; Chromium's PNG encoder writes no timestamp. Two runs on the same machine and Chromium build therefore give byte-identical files. `npm run icons:check` proves it: it generates into two temporary folders and compares SHA-256 hashes, and also compares with the committed files.

Scripts:

| Script | Command |
|---|---|
| `npm run icons` | `node tools/icons/generate-icons.mjs` |
| `npm run icons:check` | `node tools/icons/generate-icons.mjs --check` |

The generator needs a Chromium download (`npx playwright install chromium`), which the end-to-end tests already need. It is a maintainer tool run when the artwork changes; CI does not run it, because the committed PNGs are what ships and the build check validates them without a browser.

`tools/icons/png.mjs` is a minimal PNG reader in plain Node (`node:zlib`): it reads the IHDR (width, height, bit depth, colour type) and, for 8-bit RGB or RGBA non-interlaced images (what Chromium writes), inflates and unfilters the scanlines into an RGBA buffer. It is used by the build check and its tests, never by the app.

### 4. PWA adapter (`src/app/pwa-register.ts`)

```ts
import { registerSW } from "virtual:pwa-register";
import type { PwaAdapter } from "./pwa-status";

export function createRegisterSwAdapter(): PwaAdapter {
  let update: ((reload?: boolean) => Promise<void>) | null = null;
  return {
    start(listeners) {
      update = registerSW({
        immediate: false,                        // register after the window load event, off the first paint
        onOfflineReady: listeners.onOfflineReady,
        onNeedRefresh: listeners.onNeedRefresh,
        onRegisterError: listeners.onRegisterError,
      });
    },
    applyUpdate() {
      return update ? update() : Promise.resolve();
    },
  };
}
```

- Types come from `/// <reference types="vite-plugin-pwa/vanillajs" />` in a new `src/app/pwa-env.d.ts`. No `compilerOptions.types` array is added to `tsconfig.json`, because that would stop other `@types` packages loading automatically.
- In the dev server the plugin's dev options are off, so the virtual module registers nothing and no callback fires. The app behaves as it does today.
- `main.tsx` builds services with the adapter: `<App services={getServices({ pwa: createRegisterSwAdapter() })} />`.

### 5. PWA status controller (`src/app/pwa-status.ts`)

```ts
export interface PwaListeners {
  onOfflineReady(): void;
  onNeedRefresh(): void;
  onRegisterError(error: unknown): void;
}

/** The side-effect boundary for the service worker. Faked in tests (Requirement 13.2). */
export interface PwaAdapter {
  start(listeners: PwaListeners): void;
  /** Activates the waiting worker; the page reloads when it takes control. */
  applyUpdate(): Promise<void>;
}

export interface PwaStatusDeps {
  readonly adapter: PwaAdapter | null;          // null: no PWA (tests, dev server without plugin)
  readonly hub: Pick<ScreenHub, "subscribe">;   // alarm.screenHub: forwards presses only while the Alarm is idle
  readonly seen: OfflineNoteStore;
  readonly isAlarmActive: () => boolean;
  /** Called with the Message and log just before an update is applied (D6). */
  readonly saveCarryOver: () => void;
}

export interface PwaStatus {
  getSnapshot(): PwaSnapshot;
  subscribe(listener: () => void): () => void;
  start(): void;                // calls adapter.start and subscribes to the hub
  stop(): void;                 // unsubscribes from the hub
  /** The Update_Item's confirmed action. Ignored unless an update is waiting and the Alarm is idle. */
  requestUpdate(): void;
}

export function createPwaStatus(deps: PwaStatusDeps): PwaStatus;
```

Event mapping into the reducer (component 6):

| Source | Reducer event |
|---|---|
| `onOfflineReady` | `{ type: "offline-ready", seenStored: seen.hasSeen() }` |
| `onNeedRefresh` | `{ type: "need-refresh" }` |
| hub `down` | `{ type: "switch-down" }` |
| hub `up` | `{ type: "switch-up" }` |
| `requestUpdate()` | `{ type: "apply-requested", alarmActive: isAlarmActive() }` |
| `onRegisterError` | none; the snapshot's `registration` becomes `"failed"` for diagnostics only |

Effects returned by the reducer are performed in order: `"store-seen"` calls `seen.markSeen()`; `"apply-update"` calls `saveCarryOver()` and then `adapter.applyUpdate()`.

The hub subscription is passive: the controller reads events and never calls `preventDefault`, never changes focus, and never touches the Compose controller, so switch processing is the same with or without the Ready_Note (Requirements 5.3, 5.4). It subscribes to `alarm.screenHub`, as every screen does, so the Alarm_Controller stays the only subscriber of the real hub.

### 6. Reducer (`src/app/pwa-notes.ts`)

```ts
export interface PwaNotesState {
  readonly readyNote: "hidden" | "shown";
  /** True once a press has begun since the note appeared. */
  readonly pressSinceShown: boolean;
  /** The note has been shown during this page load (Requirement 5.9). */
  readonly shownThisLoad: boolean;
  readonly updateWaiting: boolean;
  readonly applying: boolean;
  readonly announcement: { readonly id: number; readonly text: string } | null;
}

export type PwaNotesEvent =
  | { readonly type: "offline-ready"; readonly seenStored: boolean }
  | { readonly type: "need-refresh" }
  | { readonly type: "switch-down" }
  | { readonly type: "switch-up" }
  | { readonly type: "apply-requested"; readonly alarmActive: boolean };

export type PwaEffect = "store-seen" | "apply-update";

export function initialPwaNotesState(): PwaNotesState;
export function pwaNotesReduce(state: PwaNotesState, event: PwaNotesEvent): { state: PwaNotesState; effects: readonly PwaEffect[] };
```

Rules (the reducer is total: every event in every state returns a valid state):

| Event | Condition | Result |
|---|---|---|
| `offline-ready` | `!seenStored && !shownThisLoad` | `readyNote: "shown"`, `pressSinceShown: false`, `shownThisLoad: true`, announce "Ready offline", effect `store-seen` |
| `offline-ready` | otherwise | unchanged, no effect |
| `need-refresh` | `!updateWaiting` | `updateWaiting: true`, announce "Update ready in the menu" |
| `need-refresh` | already waiting | unchanged |
| `switch-down` | `readyNote === "shown"` | `pressSinceShown: true` |
| `switch-up` | `readyNote === "shown" && pressSinceShown` | `readyNote: "hidden"`, `pressSinceShown: false` |
| `switch-down` / `switch-up` | otherwise | unchanged |
| `apply-requested` | `updateWaiting && !alarmActive && !applying` | `applying: true`, effect `apply-update` |
| `apply-requested` | otherwise | unchanged, no effect |

An announcement gets `id = previous id + 1`, so the `LiveRegion` reads it once and a later identical text would be read again. A `switch-up` whose `down` happened before the note appeared does not hide it (D5).

### 7. Seen flag (`src/state/offline-note-store.ts`)

```ts
export const OFFLINE_READY_SEEN_KEY = "sounder:v1:offline-ready-seen";

export interface OfflineNoteStore {
  hasSeen(): boolean;
  markSeen(): void;
}

/** Pass a Storage, or null for memory only. Defaults to localStorage, falling back to memory if it is missing or throws. */
export function createOfflineNoteStore(storage?: Storage | null): OfflineNoteStore;
```

- Stored value: the string `"1"`. Any other stored value, including a damaged one, reads as not seen. A flag this small needs no Zustand store; the module follows the `resolveStorage` pattern of `vocabulary-store.ts` and `phrases-store.ts`.
- If `localStorage` is missing or throws, the store keeps the flag in memory, and the reducer's `shownThisLoad` keeps the note to once per page load (Requirement 5.9).

### 8. Carry-over (`src/app/carry-over.ts`, D6)

```ts
export const CARRY_OVER_KEY = "sounder:v1:carry-over";

export interface CarryOver {
  readonly message: string;
  readonly log: readonly { readonly text: string; readonly spokenAt: number }[];
}

export function encodeCarryOver(state: ComposerState): string;               // JSON {"v":1,"message":…,"log":[…]}
export function decodeCarryOver(raw: string | null): CarryOver | null;       // never throws; null for anything invalid
export function toComposerState(carry: CarryOver): ComposerState;            // tape empty, log timestamps rebased
export function takeCarryOver(storage: Storage | null): ComposerState | undefined; // reads, deletes, decodes
export function saveCarryOver(storage: Storage | null, state: ComposerState): void; // never throws
```

- `LogEntry.timestamp` is monotonic clock time and restarts near zero after a reload. `toComposerState` therefore rebases the carried entries to `timestamp = i - n` for entry `i` of `n` (all negative, strictly increasing), so they keep their order and sort before anything spoken after the reload. `spokenAt` (wall time, display only) is kept.
- The tape is not carried; it is a record of the last few seconds.
- `createServices` calls `takeCarryOver(sessionStorage)` once and passes the result to `createSession(initial)`, which already accepts an initial state.
- `decodeCarryOver` rejects (returns null) anything that is not version 1, has a non-string message, a non-array log, or a log entry without a string `text` and a finite `spokenAt`. Messages and log texts pass through unchanged; sentence case is not re-applied.

### 9. Ready_Note (`src/ui/shared/ReadyNote.tsx`)

```tsx
interface ReadyNoteProps { readonly visible: boolean }
export function ReadyNote({ visible }: ReadyNoteProps): JSX.Element | null;
```

- Renders `<p className="ready-note" data-testid="ready-note">Ready offline</p>` when visible, nothing otherwise. No role and no live attribute: the announcement goes through a separate `LiveRegion` in `App.tsx`, so it is read exactly once (Requirement 5.2).
- Position: `position: fixed`, at the top inline-end corner, inside the header band's height, with `pointer-events: none`. It is outside `.app__screen`, so it never enters the layout of any screen and never changes the size of the Message, log or key (Requirement 5.8). Tokens only: `--ink-raised` background, `--paper` text, a 1 px `--rule` border, Atkinson Hyperlegible at body size. It does not use `--signal`, because nothing is happening now.
- It is not focusable, has no scan position and no handler. Switch path: none; it is information only and goes away on the release of the operator's next press.
- Reduced motion: it appears and disappears without transition either way.

### 10. Update_Item (`src/ui/compose/menu-registry.ts`, `compose-controller.ts`)

```ts
/** The Update_Item: after Alarm (900), before Close (1000). The App supplies it while an update waits. */
export function updateMenuItems(applyUpdate: () => void): readonly MenuItem[] {
  return [{
    id: "update",
    label: "Update ready",
    order: 950,
    confirm: { confirmLabel: "Update now", cancelLabel: "Cancel" },
    action: () => applyUpdate(),
  }];
}
```

`ComposeControllerDeps` gains one optional field:

```ts
/** Extra items read each time the menu opens, for items that come and go (the Update_Item). */
dynamicMenuItems?: () => readonly MenuItem[];
```

At menu open, the controller builds `buildMenuItems([...deps.menuRegistry, ...(deps.dynamicMenuItems?.() ?? []), ...suggestionItems])`, the same place it already merges suggestions. With no `dynamicMenuItems` the menu is exactly as before.

`App.tsx` passes `dynamicMenuItems: () => pwa.getSnapshot().updateWaiting ? updateMenuItems(pwa.requestUpdate) : []`.

Switch path of the Update_Item:

1. Compose: long hold opens the Action_Menu.
2. Tap moves through the items; "Update ready" sits between "Alarm" and "Close".
3. Hold on "Update ready" shows the existing Confirmation_Step, titled "Update ready?", with "Cancel" highlighted first and "Update now" second (Requirement 6.6).
4. Hold on "Update now" calls `pwa.requestUpdate()`. The Message and log are saved (D6), the waiting worker activates, and the page reloads once (Requirement 6.7).
5. Hold on "Cancel", or a long hold, returns to the menu list with the Update_Item still there and the Message unchanged (Requirement 6.8). This is the existing confirmation behaviour.

While the Alarm is active, the Compose screen is `inert` and `alarm.screenHub` forwards nothing, so the item cannot be chosen; `requestUpdate` also refuses while `isAlarmActive()` is true (Requirement 6.9). Nothing ever applies an update without the operator's choice.

### 11. App shell changes (`src/app/App.tsx`, `services.ts`, `main.tsx`)

- `createServices(options?: { pwa?: PwaAdapter })` builds `seen = createOfflineNoteStore()`, `session = createSession(takeCarryOver(safeSessionStorage()))` and `pwa = createPwaStatus({ adapter: options?.pwa ?? null, hub: alarm.screenHub, seen, isAlarmActive: () => alarm.getSnapshot().active, saveCarryOver: () => saveCarryOver(safeSessionStorage(), session.getComposer()) })`. `AppServices` gains `pwa: PwaStatus`.
- `App` starts and stops `pwa` in the same effect that starts the alarm and the hub, after `alarm.start()`.
- `App` renders `<ReadyNote visible={pwaSnapshot.readyNote === "shown"} />` and a second `<LiveRegion announcement={pwaSnapshot.announcement} />`. Several live regions already exist (App, Compose, Phrases).
- `.app__screen` gains `data-offline-ready` (`"true"` once `onOfflineReady` has fired in this load) for the Offline_Test (Requirement 11.1). It is a test hook only and does not affect rendering.
- The new announcements leave `screen`, the Message, the Action_Menu and the scan highlight untouched, because the reducer state is separate from all of them (Requirement 6.5).

### 12. Build check (`tools/check-pwa-build.mjs`)

Runs after `vite build` and the bundle budget. Exports pure functions for unit tests and a `main()` that reads `dist/`.

```js
export function precacheUrls(swSource)                 // string[]: every url:"…" entry in dist/sw.js; throws if none found
export function offlineAssets(distFiles)               // string[]: index.html, manifest.webmanifest, assets/**/*.{js,css,woff2}, icons/*.{png,svg}
export function missingFromPrecache(assets, precache)  // string[]: assets not in precache, in input order
export function checkManifest(manifest, base)          // string[] of failures: start_url, scope, id, the three icons
export function checkHtmlUrls(html, base)              // string[]: href/src values that are absolute to another origin or not under base
export function checkIcon(pngBytes, spec)              // string[]: size mismatch, transparency where opaque is required, artwork outside the safe zone
```

`main()` fails (exit 1, one line per failure, naming the file) when:

- `manifest.webmanifest` `start_url`, `scope` or `id` is not `/sounder/`, or an Icon_Set manifest entry is missing or wrong (Requirements 1.2, 1.3, 10.2).
- Any Icon_Set file is missing from `dist/icons/` or has the wrong pixel size; `apple-touch-icon.png` or `icon-maskable-512.png` has a pixel with alpha below 255; or a maskable pixel that differs from `#12100E` by more than a small tolerance lies outside the Maskable_Safe_Zone (Requirements 2.2 to 2.4, 10.2).
- Any Offline_Assets file is not in the precache list of `dist/sw.js` (Requirements 3.1, 3.6, 10.2).
- `dist/index.html` has an `href` or `src` that is not under `/sounder/`, or any URL with a scheme and host; `dist/index.html` has no `theme-color` meta with `#12100E` (Requirements 1.4, 1.5, 4.2, 7.1).
- `manifest.webmanifest` contains any `http:` or `https:` URL (Requirement 4.2).
- `dist/sw.js` precache entries are not all relative paths (Requirement 4.2). The worker's own code is Workbox's, which makes no request beyond the precache and navigation fallback.

`package.json` scripts:

| Script | Command |
|---|---|
| `build` | unchanged: `tsc --noEmit && vite build && node tools/check-bundle-budget.mjs` |
| `check:build` | `npm run build && node tools/check-pwa-build.mjs` |
| `test` | `vitest run --project unit && vitest run --project perf` |
| `check` | `tsc --noEmit && eslint . && npm run test` |
| `test:e2e` | unchanged: `playwright test` (dev target, plus the `offline` project on the preview) |
| `test:e2e:preview` | `E2E_TARGET=preview playwright test` |
| `icons`, `icons:check` | see component 3 |

`tools/check-bundle-budget.mjs` keeps its word-list precache check; the new script covers everything else.

### 13. Deploy_Workflow (`.github/workflows/deploy.yml`)

```yaml
# Deploys Sounder to GitHub Pages. One-time setup: Settings > Pages > Source: GitHub Actions.
name: Deploy
on:
  push:
    branches: [main]
  workflow_dispatch:

permissions:
  contents: read

concurrency:
  group: pages
  cancel-in-progress: false   # let a running deployment finish; at most one at a time

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version-file: package.json   # reads engines.node ("26.x")
          cache: npm
      - run: npm ci
      - run: npm run check
      - run: npm run check:build
      - uses: actions/upload-pages-artifact@v5
        with:
          path: dist

  deploy:
    needs: build
    runs-on: ubuntu-latest
    permissions:
      pages: write
      id-token: write
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - uses: actions/configure-pages@v6
      - id: deployment
        uses: actions/deploy-pages@v5
```

- Job-level `permissions` replace the workflow-level block, so the deploy job has exactly `pages: write` and `id-token: write`, and the build job has `contents: read` (Requirement 8.5).
- `npm run check` runs the Perf_Test in its sequential project (D9).
- The upload includes `dist/.vite/manifest.json`. It is harmless build metadata; the service worker does not precache it.

A second workflow, `.github/workflows/perf-soak.yml`, triggered only by `workflow_dispatch` with `contents: read`, runs `npm ci` and then `npm run check` 20 times in a shell loop that stops at the first failure. It is how Requirement 9.6 is verified on the CI_Runner, and it is kept for re-checking after changes to the suggestion engine.

### 14. Perf_Test (`src/compose/suggest/suggest.perf.test.ts`, `perf-stats.ts`, `vitest.config.ts`)

- `percentile(values, p)` moves to `src/compose/suggest/perf-stats.ts` with the same nearest-rank definition: sort a copy ascending and take index `min(n - 1, floor(n × p))`. It throws on an empty array or a `p` outside [0, 1]. A `summarise(times)` helper returns `{ count, median, p99 }`. The file is imported only by tests, so it is not in the bundle.
- The test keeps its fixture, its 200-call warm-up (Requirement 9.1), about 3,000 measured calls (Requirement 9.2, at least 2,000), the budget median < 2 ms and p99 < 8 ms (Requirement 9.3) and `retry: 2`. It asserts on `summarise(times)` only, never on one call (Requirement 9.2).
- `vitest.config.ts` defines two projects that extend the root config (aliases, plugins, jsdom):

```ts
test: {
  projects: [
    { extends: true, test: { name: "unit", include: UNIT_INCLUDE, exclude: ["**/*.perf.test.ts", "**/node_modules/**"] } },
    { extends: true, test: { name: "perf", include: ["src/**/*.perf.test.ts"], fileParallelism: false } },
  ],
}
```

  `UNIT_INCLUDE` is today's include list plus `tools/icons/**/*.test.ts` and `tools/*.test.ts`. `npm run test` runs `unit` to completion, then `perf`, so no other test file runs while timings are taken.

- The comment at the top of the test (Requirement 9.5) says, in substance:
  - Why the statistic is stable on a shared two-core runner: the median and the 99th percentile of about 3,000 calls ignore the 30 slowest calls, so a few garbage-collection pauses or a moment of CPU steal cannot fail the test; the test runs alone in the `perf` project, so no other test file competes for the two cores; and the warm-up means JIT compilation is not measured.
  - Why the budget still means something on a fast machine: the budget is the phone budget from `suggestions-and-shorthand` Requirement 11.3, and a regression that matters on a phone, such as going back to scanning all learned words on every letter, multiplies the per-call cost and shows first in the 99th percentile, which on a laptop has about 30 times headroom and on the CI_Runner less. The on-device cost is covered separately by the `perf` Playwright project, which measures long tasks on the production build at 4× CPU throttling.
- No ratio guard is added (D9). A guard that compares `computeSuggestions` against a reference workload would itself depend on how two different workloads respond to a busy machine, which is the noise this change removes. If the soak (component 13) ever fails, that is the time to add one.
- Requirement 9.7: a search of the unit project for `performance.now`, `Date.now` and `hrtime` in assertions finds only the Perf_Test today. Task-level review keeps it so. Vitest's per-test timeout is not an assertion on elapsed time, but `docs/build-log.md` records one existing timeout flake in `tree-layout.test.ts`; running the Perf_Test separately also removes one source of load from the unit run.

### 15. Playwright configuration and end-to-end tests

Base path changes (D8), every place that hard-codes the dev or preview root:

| File | Change |
|---|---|
| `playwright.config.ts` `use.baseURL` | `http://localhost:5173/sounder/` (or the preview URL when `E2E_TARGET=preview`) |
| `playwright.config.ts` `webServer[0].url` | `http://localhost:5173/sounder/` |
| `playwright.config.ts` `webServer[1].url` and the `perf` project's `baseURL` | `http://localhost:4173/sounder/` |
| `tests/e2e/helpers/switch.ts` `openApp` | `page.goto("./")`. With a base URL that has a path, `"/"` resolves to the origin root and would miss `/sounder/`. |
| `tests/e2e/welcome.spec.ts`, `tests/e2e/suggestions-perf.spec.ts` | `page.goto("./")` |
| `README.md` | `http://localhost:5173/sounder/` |
| `.kiro/agents/switch-auditor.json` prompt | `http://localhost:5173/sounder/` |

Projects:

| Project | Target | Matches | Notes |
|---|---|---|---|
| `chromium`, `mobile-chrome` | dev server, or preview with `E2E_TARGET=preview` | every spec except perf and offline | On the preview target these projects set `serviceWorkers: "block"`, so no Ready_Note or update announcement appears at a random moment in a switch-flow test, and `page.route` keeps working. The PWA behaviour is tested only in the `offline` project. |
| `offline` | always the preview | `offline.spec.ts`, `deploy-paths.spec.ts` | Desktop Chrome. Service workers allowed. Runs in a default `npm run test:e2e` (Requirement 10.5). |
| `perf` | always the preview | `suggestions-perf.spec.ts` | Unchanged apart from the URL. Depends on the other projects so it runs last. |

The preview web server is started whenever any project needs it, as today.

Offline_Test (`tests/e2e/offline.spec.ts`, Requirements 3.2 to 3.4, 4.3, 11):

1. Record every request on the browser context (`context.on("request")`, which includes service-worker requests) and every `requestfailed`.
2. Real time: `page.goto("./")`. Wait until `navigator.serviceWorker.controller` is set (via `page.waitForFunction`) and `.app__screen` has `data-offline-ready="true"`. The page is under service-worker control because of `clientsClaim`.
3. `context.setOffline(true)`. Install the fake clock (`page.clock.install`), then `page.reload()`, then pause the clock with the same "pause a little after now" loop that `openApp` uses (moved into a shared `pauseClock(page)` helper).
4. Wake with one Space press, key "E" with `keyLetters(page, "E")`, and assert that the Message shows "E" (Requirement 11.3).
5. Assert that the responses for the `index.html` navigation, at least one `.woff2` font file and the `word-list-*.js` chunk after the reload all have `response.fromServiceWorker() === true` (Requirements 3.3, 11.4). The word-list chunk is requested once Compose shows.
6. Assert that every recorded request's origin is `http://localhost:4173` (Requirement 4.3) and that no request failed.

Only Space keydown and keyup operate the app; the browser APIs used are the network state, the clock and read-only inspection (Requirement 11.5).

Deploy-path test (`tests/e2e/deploy-paths.spec.ts`, Requirements 7.2, 1.4): loads `./` on the preview, waits for the Welcome heading and for the worker registration, and asserts there was no failed request and no response with status 400 or above, and that the manifest link resolves to `/sounder/manifest.webmanifest`.

Ready_Note and Update_Item end-to-end (Requirements 5, 6): in the `offline` project,

- `ready-note.spec.ts`: fresh context, the note appears with "Ready offline"; the live region text is "Ready offline"; message, log and key bounding boxes measured at 360 × 640 with the note visible equal those after it hides, and the note's box does not intersect them; the next press's release hides it; a reload does not show it again.
- `update.spec.ts`: a real update needs two different builds served one after the other from the same origin. The test builds once into `dist/`, loads it, then serves a second copy of `dist/` whose `sw.js` has one extra byte appended (a new revision the browser treats as an update), using `context.route` on `**/sounder/sw.js` only for that one file. The browser installs it, `onNeedRefresh` fires, and the test asserts the announcement "Update ready in the menu", opens the Action_Menu with a long hold, scans to "Update ready", holds, checks that "Cancel" is highlighted first, cancels, re-opens, confirms "Update now", and asserts one reload with the Message keyed before it still shown. If the browser's worker-script fetch bypasses `context.route` (Playwright documents limits on routing service-worker traffic), the implementing task replaces the route with a tiny same-origin static server that swaps the folder it serves between two builds; only if neither works is the test skipped with that reason, leaving the flow covered by the App-level test with a fake adapter (Testing Strategy) and the manual check on the deployed site listed in the task list. No test flag is added to production code.

### 16. README rewrite

Approach: write the README from the repository, not from the old README. Each claim is checked against the code at the time of writing and recorded in the task's notes.

Section order (Requirement 12.1): what Sounder is and who it is for; screenshots; live link; the first minute; features (available, then planned); keyboard and switch controls; running locally; testing; project structure; "How Kiro built Sounder"; medical disclaimer; licence.

Claims to check against the code:

| Claim | Check against |
|---|---|
| Live link | `https://gameboy-prime.github.io/sounder/`, matches `BASE_PATH` and the git remote `Gameboy-prime/sounder` |
| Screenshots | Each image in `docs/screenshots/` exists. Placeholders, clearly labelled, for the Phrases screen, the Alarm overlay, the Ready_Note and the Update_Item, which have no screenshot yet. The existing images predate the suggestion strip (build log); say so in a caption or regenerate with `npm run screenshots`. |
| First minute | Welcome copy in `WelcomeScreen.tsx`; "any press wakes it" in `App.tsx` `WAKE_SCREENS` |
| Available features | Compose (tree, tape, hold meter, message, log), suggestions and shorthand, quick phrases, alarm (keyed SOS and menu item), keyboard, pointer and gamepad sources (`src/input/`), one- and two-switch keying, adaptive timing, speech, sound modes, offline PWA, Ready_Note, Update_Item. Each named by the module that implements it. |
| Planned | Learn, Settings and About (placeholders, F14), blink input (no source in `src/input/`), ghost operator (`tools/ghost-operator/` empty), sentence expansion. Blink input is never listed as a working switch (Requirement 12.4). |
| Controls | Gestures and default thresholds from `src/engine` defaults (unit 240 ms, dot/dash 2 units, long hold 7 units, letter pause 4, word pause 9, minimum press 30 ms); Space as the default Switch_Key from `keyboard-source.ts`; the Action_Menu items in order from `App.tsx` and `menu-registry.ts` (suggestions, Space, Delete, Speak, Phrases, Clear message, Clear learned words, Alarm, Update ready when waiting, Close); command codes from `morse-engine.md` and the codec |
| Commands | Every script in `package.json` after this spec, with what it does |
| Structure | Folders that exist, from `ls`, matched against `structure.md` |
| Storage keys | `sounder:v1:compose-settings`, `sounder:v1:vocabulary`, `sounder:v1:phrases`, `sounder:v1:offline-ready-seen`, and `sounder:v1:carry-over` in sessionStorage, from a grep of `sounder:v1:` in `src/` |
| Kiro specs | Each folder in `.kiro/specs/`: `morse-engine`, `switch-input`, `compose-screen`, `compose-design-pass`, `suggestions-and-shorthand`, `phrases-and-alarm`, `offline-and-deploy` |
| Steering | Each file in `.kiro/steering/`: `product.md`, `tech.md`, `structure.md`, `one-switch.md`, `morse-engine.md`, `design-language.md` |
| Hooks | Each file in `.kiro/hooks/` with its trigger: `build-log` (PostTaskExec), `check-on-stop` (Stop), `engine-guard` (PostFileSave), `offline-guard` (PostFileSave), `one-switch-review` (PostFileCreate), `write-guard` (PreToolUse) |
| Agents | `switch-auditor` only (D2) |
| MCP servers | `context7` and `playwright` from `.kiro/settings/mcp.json`; `playwright` also in `switch-auditor.json` |
| How Kiro was used | Built through the Kiro CLI (`kiro-cli chat`) in headless sessions; each spec written in spec mode and implemented in the same session in default mode (Requirement 12.5). No "agentic IDE", no "generated and reviewed inside Kiro" (Requirement 12.8). |
| Property-based testing | Count of `*.property.test.ts` files, recounted at writing time (40 today in `src/` and `tools/`, none elsewhere), plus at least two findings from `docs/build-log.md` named by task: `morse-engine` task 7 (adaptive threshold counter-example, starting unit 561 ms against a 60 ms dot) and `morse-engine` task 20.3 (Property 8 counter-example "?)") |
| Offline | How to install, that it works offline after the first load, the Ready_Note, the Update_Item and that an update keeps the Message and log |
| GitHub Pages setup | The one-time "Source: GitHub Actions" step (D11) |
| Disclaimer and licence | Medical disclaimer kept; MIT with links to `LICENSE` and `NOTICE.md` (Requirement 12.11) |

The final README task ends with a grep-based check list: every backticked command appears in `package.json`, every path exists, and every count matches a recount.

## Data Models

### Persisted and session keys

| Key | Storage | Shape | Written | Read |
|---|---|---|---|---|
| `sounder:v1:offline-ready-seen` | localStorage | the string `"1"` | when the Ready_Note is first shown | on each `offline-ready` callback |
| `sounder:v1:carry-over` | sessionStorage | `{"v":1,"message":string,"log":[{"text":string,"spokenAt":number}]}` | just before an update is applied | once at start-up, then deleted |

Both keys follow the `sounder:v1:*` namespace. A later shape change bumps `v` inside the carry-over value; a reader that sees an unknown version returns null and the app starts empty, which is safe because the value lives for one reload only. The seen flag has no shape to migrate.

### Web_Manifest (generated)

```json
{
  "id": "/sounder/",
  "name": "Sounder",
  "short_name": "Sounder",
  "description": "A single-switch Morse communicator that speaks for people who cannot speak or type.",
  "start_url": "/sounder/",
  "scope": "/sounder/",
  "display": "standalone",
  "orientation": "portrait-primary",
  "background_color": "#12100E",
  "theme_color": "#12100E",
  "lang": "en",
  "icons": [
    { "src": "icons/icon-192.png", "sizes": "192x192", "type": "image/png" },
    { "src": "icons/icon-512.png", "sizes": "512x512", "type": "image/png" },
    { "src": "icons/icon-maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable" }
  ]
}
```

### Offline_Assets

The set the build check compares with the precache:

- `index.html`
- `manifest.webmanifest`
- every `assets/*.js` (entry, `workbox-window` chunk, word-list chunk, any other split chunk)
- every `assets/*.css`
- every `assets/*.woff2` (D14)
- every `icons/*.png` and `icons/icon.svg`

Excluded on purpose: `sw.js` and `workbox-*.js` (the worker itself), `.vite/manifest.json` (build metadata), `assets/*.woff` (never requested by target browsers).

### Reducer state

`PwaNotesState` as in component 6. `initialPwaNotesState()` is `{ readyNote: "hidden", pressSinceShown: false, shownThisLoad: false, updateWaiting: false, applying: false, announcement: null }`.

### Snapshot published to the UI

```ts
export interface PwaSnapshot {
  readonly readyNote: "hidden" | "shown";
  readonly updateWaiting: boolean;
  readonly offlineReady: boolean;               // onOfflineReady fired in this load (test hook)
  readonly registration: "none" | "registered" | "failed";
  readonly announcement: { readonly id: number; readonly text: string } | null;
}
```

### Dependencies

No package is added to `package.json`.

- `workbox-window` 7.4.1 (MIT) is already installed as a dependency of `vite-plugin-pwa`. `virtual:pwa-register` imports it lazily, so it becomes a separate chunk of a few kilobytes, loaded after the window load event and not part of the initial JavaScript budget. Justification: it is the plugin's documented way to drive prompt-style updates, and writing the waiting and skip-waiting handshake by hand would duplicate it.
- Icon rendering uses the installed `@playwright/test` 1.65.1 and its Chromium, a dev dependency the end-to-end tests already need. `sharp` was considered and rejected: it would be a new dev dependency with native binaries, for a task that runs only when the artwork changes.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Of the code in this feature, the pure parts suit property-based testing: the PWA notes reducer, the menu placement, the carry-over codec, the build-check set logic and the percentile helper. It does not fit the configuration (manifest, workflow, Vite and Playwright settings), the icon rendering or the browser's service-worker behaviour; those are covered by examples, the build check and end-to-end tests (see Testing Strategy).

Reflection on the prework: the Ready_Note criteria 5.1, 5.5, 5.7 and 5.9 describe one state machine and are merged into Property 1, which compares the reducer with a small model. Announcements for 5.2 and 6.4 share Property 2. Criteria 6.7 and 6.9 are both about when an update may be applied and share Property 3. Criteria 6.2 and 6.3 are one placement rule (Property 5). Criteria 3.1 and 3.6 are one set rule (Property 6). The carry-over codec, added by decision D6, gets a round trip (Property 7) and a totality property (Property 8), because they find different bugs.

### Property 1: Ready_Note visibility follows the model

*For any* sequence of reducer events (`offline-ready` with any `seenStored` value, `need-refresh`, `switch-down`, `switch-up`, `apply-requested` with any `alarmActive` value), the reducer's `readyNote` after each event equals that of a reference model in which: the note becomes shown only on the first `offline-ready` of the sequence whose `seenStored` is false, and only if it has not been shown before in the sequence; once shown, it becomes hidden at the first `switch-up` that follows a `switch-down` received while it was shown; and no other event changes it. The `store-seen` effect is emitted exactly on the events where the note becomes shown.

**Validates: Requirements 5.1, 5.5, 5.6, 5.7, 5.9**

### Property 2: Each PWA announcement is made at most once per load

*For any* sequence of reducer events, the announcements produced (counted by distinct `id`) include "Ready offline" exactly as many times as the note became shown (zero or one) and "Update ready in the menu" exactly once if the sequence contains at least one `need-refresh` and zero times otherwise; announcement ids strictly increase; and `switch-down`, `switch-up` and `apply-requested` never produce an announcement.

**Validates: Requirements 5.2, 6.4**

### Property 3: An update is applied only by the operator, once, with the Alarm idle

*For any* sequence of reducer events, the number of `apply-update` effects is at most one; an `apply-update` effect is emitted only on an `apply-requested` event with `alarmActive` false that comes after at least one `need-refresh`; and no event other than `apply-requested` ever emits it.

**Validates: Requirements 6.1, 6.7, 6.9**

### Property 4: The PWA status does not change how presses are processed

*For any* sequence of switch presses with arbitrary durations and gaps (including presses shorter than the minimum press and long holds), and any point in that sequence at which the fake adapter reports `offline-ready` and `need-refresh`, the Compose controller's Composer_State, menu view and announcements after each event are equal to those of a run with the same presses and no PWA status subscribed to the hub.

**Validates: Requirements 5.3, 5.4, 6.5**

### Property 5: The Update_Item sits after Alarm and before Close, and only while an update waits

*For any* list of zero to three suggestion views and any value of `updateWaiting`, the menu built from the App's registry, the dynamic items and the suggestion items contains an item labelled "Update ready" if and only if `updateWaiting` is true; when it is present, the item immediately before it is "Alarm" and the item immediately after it is "Close"; and the order of every other item is the same as in the menu built with `updateWaiting` false.

**Validates: Requirements 6.2, 6.3**

### Property 6: The precache check reports exactly the missing Offline_Assets

*For any* list of build-output file paths and any list of precache URLs, `missingFromPrecache(offlineAssets(files), precache)` returns exactly the files that match the Offline_Assets rules (`index.html`, `manifest.webmanifest`, `assets/*.js`, `assets/*.css`, `assets/*.woff2`, `icons/*.png`, `icons/icon.svg`) and are absent from the precache, in input order and without duplicates; it returns an empty list if and only if every such file is precached; and files outside those rules (`sw.js`, `workbox-*.js`, `.vite/*`, `assets/*.woff`) never appear in the result.

**Validates: Requirements 3.1, 3.6, 10.2**

### Property 7: Carry-over round trip

*For any* Composer_State whose message is any string and whose log holds any number of entries with any text and any finite `spokenAt`, `toComposerState(decodeCarryOver(encodeCarryOver(state)))` has the same message, a log with the same texts and `spokenAt` values in the same order, an empty tape, and log timestamps that are all negative and strictly increasing.

Decision D6 keeps the Message unchanged by the update flow.

**Validates: Requirements 6.8**

### Property 8: Carry-over decoding is total

*For any* string, including arbitrary JSON values, JSON with a wrong `v`, wrong field types, non-finite numbers and text that is not JSON, `decodeCarryOver` returns either null or a CarryOver whose message is a string and whose log entries each have a string `text` and a finite `spokenAt`, and it never throws.

Under decision D6, a damaged value never breaks start-up.

**Validates: Requirements 6.8**

### Property 9: Percentile is a nearest-rank order statistic

*For any* non-empty array of finite numbers and any `p` and `q` in [0, 1] with `p ≤ q`: `percentile(values, p)` is an element of `values`; it equals the element at index `min(n - 1, floor(n × p))` of the ascending sort of `values`; `percentile(values, p) ≤ percentile(values, q)`; the result is the same for any permutation of `values`; and the input array is not modified.

**Validates: Requirements 9.2, 9.3**

## Error Handling

| Situation | Behaviour |
|---|---|
| The browser has no service-worker support (some private modes, old browsers) | `registerSW` does nothing. No Ready_Note, no Update_Item. Sounder works online as today. Nothing is shown, because nothing the operator does changes; the README says offline use needs a browser with service workers. |
| Registration fails (`onRegisterError`) | The snapshot's `registration` becomes `"failed"`. No note, no item, no retry loop. The error is not logged to any server (there is none) and is not shown to the operator. |
| `localStorage` missing or throwing | The seen flag lives in memory; the Ready_Note shows at most once per page load (Requirement 5.9). |
| `sessionStorage` missing or throwing when an update is applied | `saveCarryOver` swallows the error and the update proceeds; the Message and log are lost (D6). |
| Damaged carry-over value | `decodeCarryOver` returns null and the key is deleted; the app starts empty (Property 8). |
| `applyUpdate` rejects or the new worker never takes control | `applying` stays true, so the Update_Item cannot start a second update in this load; the page keeps running the current version, and the item stays in the menu. The next navigation retries naturally. |
| The operator requests an update while the Alarm is active | Refused by the reducer (Property 3). In practice impossible, because the Compose screen is inert during the Alarm. |
| A new version is found while the menu is open | The announcement plays; the item appears at the next menu open (D12). |
| Offline first visit (never loaded with a connection) | The browser's own offline page. Nothing Sounder can do; the README says the first load needs a connection. |
| Icon generator: SVG missing or unparseable | Exit 1 with a message naming `public/icons/icon.svg` (Requirement 2.8). |
| Icon generator: Chromium not installed | Exit 1 with "Run `npx playwright install chromium` first." |
| Build check: `dist/` or `dist/sw.js` missing | Exit 1 naming the missing path. |
| Build check: no `url:"…"` entries found in `sw.js` | Exit 1 saying the precache list could not be read, so a change in Workbox's output format fails loudly instead of passing with an empty list. |
| Deploy: any step fails | The build job stops; the deploy job does not run; the previous deployment stays live (Requirement 8.8). |
| Deploy: Pages source not set to "GitHub Actions" | `configure-pages` or `deploy-pages` fails with GitHub's message; the README and the workflow header give the one-time fix (D11). |

## Testing Strategy

The feature uses both kinds of test, following `tech.md` "Testing rules": property-based tests for the pure logic, example-based tests for specific behaviour and configuration, and switch-only end-to-end tests for the browser behaviour.

### Property-based tests

- Library: fast-check 4 (already installed), run by Vitest in the `unit` project.
- At least 100 runs per property (`{ numRuns: 100 }` or more).
- One test per property, tagged with a comment in the form `// Feature: offline-and-deploy, Property N: <title>`.
- A failing property is a finding: keep the shrunk counter-example as a regression example in the matching `*.test.ts` file and record it in `docs/build-log.md`.

| Property | File |
|---|---|
| 1, 2, 3 | `src/app/pwa-notes.property.test.ts` |
| 4 | `src/app/pwa-status.property.test.ts` (uses the Compose test rig from `src/ui/compose/test-helpers.ts`, a fake hub and a fake `PwaAdapter`) |
| 5 | `src/ui/compose/menu-registry.property.test.ts` (extends the existing file) |
| 6 | `tools/check-pwa-build.property.test.ts` (Node environment) |
| 7, 8 | `src/app/carry-over.property.test.ts` |
| 9 | `src/compose/suggest/perf-stats.property.test.ts` |

Generators:

- Reducer events: `fc.oneof` over the five event shapes with `fc.boolean()` for `seenStored` and `alarmActive`; sequences of 0 to 60 events, so long sequences with repeated `offline-ready` and `need-refresh` are common.
- Press sequences for Property 4: reuse the existing press arbitraries in `src/ui/compose/test-helpers.ts` or `src/compose/test-helpers.ts`, plus an index at which the adapter fires its callbacks.
- File lists for Property 6: paths built from the rule patterns and from near misses (`assets/x.woff`, `icons/x.jpg`, `.vite/manifest.json`, `sw.js`, `workbox-abc.js`), with random subsets placed in the precache.
- Composer states for Property 7: `fc.string()` and `fc.fullUnicodeString()` for messages and texts, finite doubles for `spokenAt`.
- Strings for Property 8: `fc.json()`, `fc.string()`, and objects mutated from a valid carry-over value.

### Example-based unit tests

| File | Covers |
|---|---|
| `src/app/pwa-notes.test.ts` | Each table row of the reducer; a press already down when the note appears does not hide it (D5) |
| `src/app/pwa-status.test.ts` | Effects are performed: `markSeen` called, `saveCarryOver` called before `applyUpdate`; hub unsubscribed on `stop`; null adapter does nothing |
| `src/app/carry-over.test.ts` | Key name `sounder:v1:carry-over`; `takeCarryOver` deletes the key; throwing storage on save and on take |
| `src/state/offline-note-store.test.ts` | Key name `sounder:v1:offline-ready-seen`, value `"1"`; damaged value reads as unseen; throwing storage falls back to memory |
| `src/ui/shared/ReadyNote.test.tsx` | Text "Ready offline"; renders nothing when hidden; no role, not focusable |
| `src/ui/compose/compose-controller.test.ts` | `dynamicMenuItems` read at each menu open; frozen while open (D12); Update_Item confirmation shows "Cancel" then "Update now"; Cancel and long hold return to the list with the item still there and the Message unchanged; "Update now" calls the action once |
| `src/ui/compose/ActionMenu.test.tsx` | "Update ready" is rendered as a text label (Requirement 6.10) |
| `src/app/App.test.tsx` | With a fake adapter: `offline-ready` shows the note and announces once, a press release hides it, focus and the Compose snapshot unchanged (Requirement 5.3); `need-refresh` with the menu open leaves the menu and highlight unchanged (Requirement 6.5); a carried-over state from a fake `sessionStorage` appears as the Message and log |
| `tools/check-pwa-build.test.ts` | `checkManifest` pass and each failure; `checkHtmlUrls` with a root URL outside the base and with an `https://` URL; `precacheUrls` on a fixture of Workbox output and on text with no entries (throws) |
| `tools/icons/png.test.ts` | Reads the IHDR of every committed Icon_Set file and checks sizes (Requirement 2.2); `checkIcon` passes on the committed maskable and apple-touch icons and fails on synthetic buffers with one transparent pixel or one artwork pixel outside the safe zone (Requirements 2.3, 2.4); every Icon_Set file exists in `public/icons/` (Requirement 2.7) |
| `src/compose/suggest/perf-stats.test.ts` | Empty input and `p` outside [0, 1] throw; a known small array gives the expected median and p99 |

These Node-side tool tests carry `// @vitest-environment node`.

### End-to-end tests (Playwright, switch only)

| Spec | Project | Covers |
|---|---|---|
| `offline.spec.ts` | `offline` (preview) | Requirements 3.2 to 3.5, 4.1, 4.3, 11.1 to 11.5 |
| `deploy-paths.spec.ts` | `offline` (preview) | Requirements 1.4, 7.1, 7.2 |
| `ready-note.spec.ts` | `offline` (preview) | Requirements 5.1, 5.2, 5.5, 5.7, 5.8 |
| `update.spec.ts` | `offline` (preview) | Requirements 6.2, 6.4, 6.6 to 6.8 (see component 15 for the fallback if routing the worker script is not possible) |
| every existing spec | `chromium`, `mobile-chrome` on dev; again on preview with `npm run test:e2e:preview` | Requirements 7.3, 7.4, 10.3 |

The operator acts only through Space keydown and keyup. Network state, the fake clock and read-only inspection of requests and the DOM are test set-up, as `one-switch.md` and Requirement 11.5 allow.

### Checks that are not tests

| Check | When |
|---|---|
| `npm run check:build` (manifest, Icon_Set, precache, URLs, budget) | Every CI run and before every deploy |
| `npm run icons:check` (determinism and committed files match) | By the maintainer after changing `icon.svg` or upgrading Playwright |
| `perf-soak.yml`, 20 consecutive `npm run check` runs on the CI_Runner | Once after this spec is implemented (Requirement 9.6), and after changes to the suggestion engine |
| Workflow review against Requirement 8 (triggers, order, versions, permissions, concurrency) | In the workflow task; then the first push to `main` and one manual dispatch |
| README claims checklist (component 16) | In the README task |
| Manual install check on a phone at the live link: install, go offline, key a letter; publish a second commit and use "Update ready" | After the first two deployments |

### Why some criteria have no property

Requirements 1, 7, 8, 10 and 12 are configuration, workflow and documentation, where one correct run proves as much as a hundred. Requirements 2.1 and 2.5 need a browser to render and are checked by `icons:check`. Requirements 3.2 to 3.5, 4.1, 4.3 and 11 are browser service-worker behaviour, tested end to end on the real build.

## Risks and follow-ups

- **Node 26 in CI, Node 24 locally (D4).** If a dependency misbehaves on Node 26, the first CI run shows it. The fix is one string in `engines.node`.
- **Routing the worker script in `update.spec.ts`.** Playwright's control over service-worker network traffic is limited; component 15 gives the fallback.
- **Existing timeout flake in `tree-layout.test.ts`** (build log, suggestions-and-shorthand task 21). Not an assertion on elapsed time and not changed here; the soak run will show whether it still occurs once the Perf_Test runs separately.
- **`suggestions-perf.spec.ts` and the service worker.** It routes `**/word-list*` with `page.route`. On a fresh context the worker does not control the first page load, so the route still applies. If that changes, set `serviceWorkers: "block"` on the `perf` project.
- **E2E in CI.** The Deploy_Workflow does not run Playwright, as Requirement 8.3 lists only `check` and `check:build`. Adding an e2e job is a reasonable follow-up once the suite is fast enough on the CI_Runner.
