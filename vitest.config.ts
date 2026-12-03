import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

/** Every test file except the wall-clock Perf_Test. */
const UNIT_INCLUDE = [
  "src/**/*.test.ts",
  "src/**/*.test.tsx",
  "src/**/*.property.test.ts",
  "tools/hooks/**/*.test.ts",
  "tools/icons/**/*.test.ts",
  "tools/*.test.ts",
];

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: false,
    passWithNoTests: true,
    coverage: {
      provider: "v8",
      reporter: ["text", "lcov"],
    },
    // `npm run test` runs `unit` to completion, then `perf`, so the Perf_Test never shares
    // the CPU with other test files (offline-and-deploy Requirement 9, design D9).
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          include: UNIT_INCLUDE,
          exclude: ["**/*.perf.test.ts", "**/node_modules/**"],
        },
      },
      {
        extends: true,
        test: {
          name: "perf",
          include: ["src/**/*.perf.test.ts"],
          fileParallelism: false,
        },
      },
    ],
  },
  resolve: {
    alias: {
      "@engine": new URL("src/engine", import.meta.url).pathname,
      "@input": new URL("src/input", import.meta.url).pathname,
      "@compose": new URL("src/compose", import.meta.url).pathname,
      "@speech": new URL("src/speech", import.meta.url).pathname,
      "@state": new URL("src/state", import.meta.url).pathname,
      "@data": new URL("src/data", import.meta.url).pathname,
      "@ui": new URL("src/ui", import.meta.url).pathname,
      "@app": new URL("src/app", import.meta.url).pathname,
    },
  },
});
