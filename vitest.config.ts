import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: false,
    include: [
      "src/**/*.test.ts",
      "src/**/*.test.tsx",
      "src/**/*.property.test.ts",
      "tools/hooks/**/*.test.ts",
    ],
    passWithNoTests: true,
    coverage: {
      provider: "v8",
      reporter: ["text", "lcov"],
    },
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
