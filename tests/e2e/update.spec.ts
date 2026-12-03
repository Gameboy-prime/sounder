/**
 * Update_Item end-to-end (offline-and-deploy Requirements 6.2, 6.4, 6.6 to 6.8), on the
 * production build.
 *
 * A real update needs a second build from the same origin. `context.route` does not see the
 * browser's own fetch of the worker script during an update check (tried first: the route was
 * never hit), so, as design component 15 allows, the test serves dist/ from a tiny same-origin
 * server that can switch to a "next" build whose sw.js has one line appended. After loading
 * the first build, the test switches and reloads, so the browser finds the new worker.
 *
 * The operator then applies it with Space keydown and keyup only: long hold, scan to
 * "Update ready", hold, Cancel first, then "Update now". The page reloads once and the
 * Message keyed before it is still there.
 */
import { expect, test } from "@playwright/test";
import { installFakeSpeech } from "./helpers/fake-speech";
import { waitForOfflineReady } from "./helpers/pwa";
import { startSwappableServer } from "./helpers/static-server";
import type { SwappableServer } from "./helpers/static-server";
import {
  highlightedLabel,
  hold,
  keyLetters,
  longHold,
  pauseClock,
  scanTo,
  tap,
  wake,
} from "./helpers/switch";

/** Not used by any web server in playwright.config.ts. */
const PORT = 4179;

let server: SwappableServer;

test.beforeAll(async () => {
  server = await startSwappableServer(PORT);
});

test.afterAll(async () => {
  await server.close();
});

test.describe("Update ready", () => {
  test("waits in the menu, Cancel keeps it, Update now reloads once and keeps the Message", async ({
    page,
  }) => {
    const appUrl = `${server.origin}/sounder/`;
    await installFakeSpeech(page);
    await page.goto(appUrl);
    await waitForOfflineReady(page);

    // A new version is published. The browser checks for it when the page registers the
    // worker again on load. This part runs in real time: the worker installs in its own thread.
    server.switchToNextBuild();
    await page.reload();
    await expect(
      page.getByTestId("live-region").filter({ hasText: "Update ready in the menu" }),
    ).toHaveCount(1, {
      timeout: 30_000,
    });
    expect(server.nextWorkerServed).toBeGreaterThan(0);
    // Nothing reloads on its own, and an update does not show the Ready_Note again.
    await expect(page.getByTestId("ready-note")).toHaveCount(0);

    await page.clock.install();
    await pauseClock(page);
    await wake(page);
    await keyLetters(page, "E");
    await expect(page.getByTestId("message-text")).toHaveText("E");

    await longHold(page);
    await scanTo(page, "Update ready");
    await hold(page);
    await expect(highlightedLabel(page)).toHaveText("Cancel");
    await hold(page); // Cancel
    await expect(highlightedLabel(page)).toHaveText("Update ready");
    await expect(page.getByTestId("message-text")).toHaveText("E");

    let navigations = 0;
    page.on("framenavigated", (frame) => {
      if (frame === page.mainFrame()) navigations++;
    });
    await hold(page); // the confirmation again
    await tap(page); // to "Update now"
    await expect(highlightedLabel(page)).toHaveText("Update now");
    const reloaded = page.waitForEvent("load", { timeout: 30_000 });
    await hold(page);
    await reloaded;
    await pauseClock(page);
    await expect(page.getByRole("heading", { name: "Sounder" })).toBeVisible();
    await wake(page);
    await expect(page.getByTestId("message-text")).toHaveText("E");
    expect(navigations).toBe(1);
    expect(await page.evaluate(() => sessionStorage.getItem("sounder:v1:carry-over"))).toBeNull();
  });
});
