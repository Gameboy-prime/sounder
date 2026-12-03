/**
 * The browser PwaAdapter: registers the service worker through vite-plugin-pwa's
 * `virtual:pwa-register` (prompt mode).
 *
 * This is the only module that imports the virtual module, and only main.tsx imports it, so
 * Vitest (which has no PWA plugin) never loads it. `registerSW` imports workbox-window lazily,
 * so it is a separate chunk loaded after the window load event (`immediate: false`).
 *
 * - `onOfflineReady`: the first worker is installed and the app shell is cached.
 * - `onNeedRefresh`: a new worker is waiting. Nothing reloads until the operator chooses
 *   "Update now"; then `applyUpdate` posts SKIP_WAITING and the page reloads once, when the
 *   new worker takes control.
 */
import { registerSW } from "virtual:pwa-register";
import type { PwaAdapter } from "./pwa-status";

export function createRegisterSwAdapter(): PwaAdapter {
  let update: ((reloadPage?: boolean) => Promise<void>) | null = null;
  return {
    start(listeners) {
      update = registerSW({
        immediate: false,
        onOfflineReady: () => listeners.onOfflineReady(),
        onNeedRefresh: () => listeners.onNeedRefresh(),
        onRegisterError: (error: unknown) => listeners.onRegisterError(error),
      });
    },
    applyUpdate() {
      return update ? update(true) : Promise.resolve();
    },
  };
}
