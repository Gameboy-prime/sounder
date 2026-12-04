import { defineConfig, devices } from "@playwright/test";

/**
 * Targets:
 * - Default: the switch-flow specs run on the dev server; the `offline` and `perf` projects
 *   always run on the production preview.
 * - `E2E_TARGET=preview` (`npm run test:e2e:preview`): the switch-flow specs run on the
 *   production preview too, with service workers blocked so no "Ready offline" note or update
 *   announcement appears at a random moment in a switch-flow test.
 * Both servers serve the app under /sounder/, as GitHub Pages does.
 */
const DEV_URL = "http://localhost:5173/sounder/";
const PREVIEW_URL = "http://localhost:4173/sounder/";
const onPreview = process.env["E2E_TARGET"] === "preview";

/** Specs that need a registered service worker and the production build. */
const PWA_SPECS = /(offline|deploy-paths|ready-note|update)\.spec\.ts/;
const PERF_SPECS = /(suggestions-perf|performance-shift)\.spec\.ts/;

const switchFlowUse = onPreview ? { baseURL: PREVIEW_URL, serviceWorkers: "block" as const } : {};

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env["CI"],
  retries: process.env["CI"] ? 2 : 0,
  workers: process.env["CI"] ? 1 : undefined,
  reporter: "html",
  use: {
    baseURL: DEV_URL,
    trace: "on-first-retry",
    // A dark-preferring device, so the first-run theme (which follows the system until the
    // operator chooses) is Telegraph, the theme every switch-flow test was written against.
    colorScheme: "dark",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"], ...switchFlowUse },
      testIgnore: [PERF_SPECS, PWA_SPECS],
    },
    {
      name: "mobile-chrome",
      use: { ...devices["Pixel 5"], ...switchFlowUse },
      testIgnore: [PERF_SPECS, PWA_SPECS],
    },
    {
      // Offline use, the deploy path, the Ready_Note and the Update_Item, on the production
      // build with service workers allowed.
      name: "offline",
      use: { ...devices["Desktop Chrome"], baseURL: PREVIEW_URL },
      testMatch: PWA_SPECS,
    },
    {
      // Timing checks run on their own after every other test, so no other browser competes
      // for the CPU while long tasks are measured. They run against the production build,
      // which is what a phone runs; React's development build is several times slower.
      name: "perf",
      use: { ...devices["Pixel 5"], baseURL: PREVIEW_URL },
      testMatch: PERF_SPECS,
      dependencies: ["chromium", "mobile-chrome", "offline"],
    },
  ],
  webServer: [
    ...(onPreview
      ? []
      : [
          {
            command: "npm run dev",
            url: DEV_URL,
            reuseExistingServer: !process.env["CI"],
          },
        ]),
    {
      command: "npm run build && npx vite preview --port 4173 --strictPort",
      url: PREVIEW_URL,
      reuseExistingServer: !process.env["CI"],
      timeout: 180_000,
    },
  ],
});
