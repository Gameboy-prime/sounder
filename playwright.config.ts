import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env["CI"],
  retries: process.env["CI"] ? 2 : 0,
  workers: process.env["CI"] ? 1 : undefined,
  reporter: "html",
  use: {
    baseURL: "http://localhost:5173",
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
      testIgnore: /suggestions-perf\.spec\.ts/,
    },
    {
      name: "mobile-chrome",
      use: { ...devices["Pixel 5"] },
      testIgnore: /suggestions-perf\.spec\.ts/,
    },
    {
      // Timing checks run on their own after every other test, so no other browser competes
      // for the CPU while long tasks are measured. They run against the production build,
      // which is what a phone runs; React's development build is several times slower.
      name: "perf",
      use: { ...devices["Pixel 5"], baseURL: "http://localhost:4173" },
      testMatch: /suggestions-perf\.spec\.ts/,
      dependencies: ["chromium", "mobile-chrome"],
    },
  ],
  webServer: [
    {
      command: "npm run dev",
      url: "http://localhost:5173",
      reuseExistingServer: !process.env["CI"],
    },
    {
      command: "npm run build && npx vite preview --port 4173 --strictPort",
      url: "http://localhost:4173",
      reuseExistingServer: !process.env["CI"],
      timeout: 180_000,
    },
  ],
});
