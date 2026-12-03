/**
 * Helpers for the PWA end-to-end specs (the `offline` project, on the production preview).
 * Set-up and read-only inspection only: the operator still acts with Space down and up alone.
 */
import { expect } from "@playwright/test";
import type { BrowserContext, Page, Request } from "@playwright/test";

export const PREVIEW_ORIGIN = "http://localhost:4173";

/** Records every request on the context (page and service worker) and every failed request. */
export function recordRequests(context: BrowserContext) {
  const requests: Request[] = [];
  const failed: string[] = [];
  context.on("request", (request) => requests.push(request));
  context.on("requestfailed", (request) =>
    failed.push(`${request.url()} (${request.failure()?.errorText ?? "failed"})`),
  );
  return { requests, failed };
}

/** Network URLs only: data: and blob: URLs never leave the page. */
export function networkUrls(requests: readonly Request[]): string[] {
  return requests.map((request) => request.url()).filter((url) => !/^(data|blob):/.test(url));
}

/**
 * Waits, in real time, until the service worker controls the page and has reported that the
 * app is cached (`data-offline-ready="true"` on the screen container).
 */
export async function waitForOfflineReady(page: Page): Promise<void> {
  await page.waitForFunction(() => navigator.serviceWorker?.controller !== null, undefined, {
    timeout: 30_000,
  });
  await expect(page.getByTestId("app-screen")).toHaveAttribute("data-offline-ready", "true", {
    timeout: 30_000,
  });
}
