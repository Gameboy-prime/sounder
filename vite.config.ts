import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  build: {
    // Read by tools/check-bundle-budget.mjs to measure the initial JavaScript.
    manifest: true,
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: "autoUpdate",
      workbox: {
        globPatterns: ["**/*.{js,css,html,ico,png,svg,woff2}"],
      },
      manifest: {
        name: "Sounder",
        short_name: "Sounder",
        description:
          "A single-switch Morse communicator that speaks for people who cannot speak or type.",
        theme_color: "#12100E",
        background_color: "#12100E",
        display: "standalone",
        orientation: "portrait-primary",
        icons: [
          {
            src: "icons/icon-192.png",
            sizes: "192x192",
            type: "image/png",
          },
          {
            src: "icons/icon-512.png",
            sizes: "512x512",
            type: "image/png",
          },
        ],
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
