/**
 * Ready_Note end-to-end (offline-and-deploy Requirements 5.1, 5.2, 5.5, 5.7, 5.8), on the
 * production preview at 360 × 640. The operator acts with Space keydown and keyup only.
 */
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";
import { installFakeSpeech } from "./helpers/fake-speech";
import { waitForOfflineReady } from "./helpers/pwa";
import { PRESS, openApp, tap, wait, wake } from "./helpers/switch";

test.use({ viewport: { width: 360, height: 640 } });

type Box = { x: number; y: number; width: number; height: number };

async function box(locator: Locator): Promise<Box> {
  const found = await locator.boundingBox();
  if (!found) throw new Error("element has no box");
  return found;
}

const intersects = (a: Box, b: Box) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/** The Message, the log and the key: what the note must never move or cover. */
function layout(page: Page) {
  return Promise.all([
    box(page.getByTestId("message")),
    box(page.getByTestId("log")),
    box(page.locator(".brass-key")),
    box(page.getByTestId("chip-source")),
  ]);
}

test.describe("Ready offline note", () => {
  test("shows once without moving or covering anything, and the next press release hides it", async ({
    page,
  }) => {
    await installFakeSpeech(page);
    // A returning operator, so the first press opens Compose at once (settings-and-learn
    // Requirement 23.4): the note must appear after that press, not during Welcome_Choices.
    await page.addInitScript(() =>
      localStorage.setItem("sounder:v1:welcome", JSON.stringify({ version: 1, chosen: "start" })),
    );
    await openApp(page);
    await wake(page);
    await expect(page.getByTestId("compose")).toBeVisible();

    // The service worker installs in real time while the page clock is paused.
    await waitForOfflineReady(page);
    const note = page.getByTestId("ready-note");
    await expect(note).toHaveText("Ready offline");
    await expect(page.getByTestId("live-region").filter({ hasText: "Ready offline" })).toHaveCount(
      1,
    );
    // It did not take focus.
    expect(await note.evaluate((element) => document.activeElement === element)).toBe(false);

    const noteBox = await box(note);
    const withNote = await layout(page);
    for (const element of withNote) expect(intersects(noteBox, element)).toBe(false);

    // The next press still keys (a dot), and its release hides the note.
    await page.keyboard.down("Space");
    await page.clock.runFor(PRESS.dot);
    await expect(note).toBeVisible();
    await page.keyboard.up("Space");
    await expect(note).toHaveCount(0);
    await expect(page.getByTestId("tape-group")).toHaveCount(1);
    // The key's return movement is a CSS transition in real time (under 150 ms), so poll.
    await expect.poll(() => layout(page)).toEqual(withNote);

    // Nothing brings it back during this load, and not after a reload.
    await tap(page);
    await wait(page, 30_000);
    await expect(note).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem("sounder:v1:offline-ready-seen"))).toBe(
      "1",
    );
    await page.reload();
    await page.clock.runFor(5_000);
    await expect(page.getByRole("heading", { name: "Sounder" })).toBeVisible();
    await page.waitForFunction(() => navigator.serviceWorker?.controller !== null);
    await expect(note).toHaveCount(0);
  });
});
