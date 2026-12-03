/**
 * Offline_Test (offline-and-deploy Requirements 3, 4 and 11), on the production preview.
 *
 * Load once with a connection, wait for the service worker to cache the app, go offline,
 * reload, and key a letter. The operator acts with Space keydown and keyup only; going
 * offline, the fake clock and request inspection are test set-up.
 */
import { expect, test } from "@playwright/test";
import type { Response } from "@playwright/test";
import { installFakeSpeech } from "./helpers/fake-speech";
import { PREVIEW_ORIGIN, networkUrls, recordRequests, waitForOfflineReady } from "./helpers/pwa";
import { keyLetters, pauseClock, wake } from "./helpers/switch";

test.describe("Offline", () => {
  test("after the first load, Sounder reloads offline and keys a letter", async ({
    page,
    context,
  }) => {
    const { requests, failed } = recordRequests(context);
    await installFakeSpeech(page);

    // First load, in real time, with a connection.
    await page.goto("./");
    await expect(page.getByRole("heading", { name: "Sounder" })).toBeVisible();
    await waitForOfflineReady(page);

    // Offline from here on. Reload under the fake clock so presses have exact lengths.
    await context.setOffline(true);
    const responses: Response[] = [];
    page.on("response", (response) => responses.push(response));
    await page.clock.install();
    await page.reload();
    await pauseClock(page);
    await expect(page.getByRole("heading", { name: "Sounder" })).toBeVisible();

    await wake(page);
    await expect(page.getByTestId("compose")).toBeVisible();
    await keyLetters(page, "E");
    await expect(page.getByTestId("message-text")).toHaveText("E");

    // The word list is requested once Compose shows; let it arrive before inspecting.
    await expect(page.getByTestId("compose")).toHaveAttribute("data-word-list", "ready");

    const navigation = responses.find((response) => response.request().isNavigationRequest());
    expect(navigation, "the reload's navigation response").toBeDefined();
    expect(navigation?.fromServiceWorker()).toBe(true);

    const fonts = responses.filter((response) => response.url().endsWith(".woff2"));
    expect(fonts.length, "at least one font after the reload").toBeGreaterThan(0);
    for (const font of fonts) expect(font.fromServiceWorker(), font.url()).toBe(true);

    const wordList = responses.filter((response) =>
      /\/assets\/word-list-[^/]+\.js$/.test(response.url()),
    );
    expect(wordList.length, "the word-list chunk after the reload").toBeGreaterThan(0);
    for (const chunk of wordList) expect(chunk.fromServiceWorker(), chunk.url()).toBe(true);

    // No request to any other origin, before or after going offline, and nothing failed.
    for (const url of networkUrls(requests)) expect(new URL(url).origin, url).toBe(PREVIEW_ORIGIN);
    expect(failed).toEqual([]);
  });
});
