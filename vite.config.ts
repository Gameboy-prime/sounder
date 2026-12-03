import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";
import { BASE_PATH, THEME, manifestIcons } from "./tools/pwa-constants.mjs";

export default defineConfig({
  // GitHub Pages serves the app at https://gameboy-prime.github.io/sounder/. The dev server and
  // the preview serve the same path, so every URL is tested as it is deployed.
  base: BASE_PATH,
  build: {
    // Read by tools/check-bundle-budget.mjs to measure the initial JavaScript.
    manifest: true,
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // An update waits for the operator: the "Update ready" menu item applies it. Nothing
      // reloads the page under the operator (offline-and-deploy Requirement 6.1).
      registerType: "prompt",
      // Registration is done by src/app/pwa-register.ts through virtual:pwa-register.
      injectRegister: null,
      workbox: {
        globPatterns: ["**/*.{js,css,html,ico,png,svg,woff2}"],
        // The first install controls the open page, so it works offline without a reload.
        // skipWaiting stays false: a waiting update is activated only by the operator.
        clientsClaim: true,
      },
      manifest: {
        id: BASE_PATH,
        name: "Sounder",
        short_name: "Sounder",
        description:
          "A single-switch Morse communicator that speaks for people who cannot speak or type.",
        lang: "en",
        start_url: BASE_PATH,
        scope: BASE_PATH,
        theme_color: THEME,
        background_color: THEME,
        display: "standalone",
        orientation: "portrait-primary",
        icons: manifestIcons(),
      },
    }),
  ],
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
