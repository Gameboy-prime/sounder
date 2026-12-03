/**
 * Deploy-path test (offline-and-deploy Requirements 1.4, 7.1 and 7.2), on the production
 * preview served under /sounder/ as on GitHub Pages: every URL resolves, nothing 404s, the
 * manifest and the service worker live under the base path.
 */
import { expect, test } from "@playwright/test";
import type { Response } from "@playwright/test";
import { PREVIEW_ORIGIN, networkUrls, recordRequests, waitForOfflineReady } from "./helpers/pwa";

test.describe("Deploy path", () => {
  test("loads under /sounder/ with no failed request, the manifest and the worker under the base", async ({
    page,
    context,
  }) => {
    const { requests, failed } = recordRequests(context);
    const responses: Response[] = [];
    context.on("response", (response) => responses.push(response));

    await page.goto("./");
    await expect(page.getByRole("heading", { name: "Sounder" })).toBeVisible();
    await waitForOfflineReady(page);

    const manifestHref = await page
      .locator('link[rel="manifest"]')
      .evaluateAll((links) => links.map((link) => (link as HTMLLinkElement).href));
    expect(manifestHref).toEqual([`${PREVIEW_ORIGIN}/sounder/manifest.webmanifest`]);
    const manifest = await page.request.get(manifestHref[0] as string);
    expect(manifest.status()).toBe(200);
    expect(await manifest.json()).toMatchObject({
      start_url: "/sounder/",
      scope: "/sounder/",
      id: "/sounder/",
    });

    const registration = await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.getRegistration();
      return { scope: reg?.scope ?? null, script: reg?.active?.scriptURL ?? null };
    });
    expect(registration).toEqual({
      scope: `${PREVIEW_ORIGIN}/sounder/`,
      script: `${PREVIEW_ORIGIN}/sounder/sw.js`,
    });

    for (const url of networkUrls(requests))
      expect(url.startsWith(`${PREVIEW_ORIGIN}/sounder/`), url).toBe(true);
    expect(failed).toEqual([]);
    const errors = responses
      .filter((response) => response.status() >= 400)
      .map((response) => `${response.status()} ${response.url()}`);
    expect(errors).toEqual([]);
  });
});
