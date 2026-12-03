import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { installFakeSpeech, spokenTexts } from "./helpers/fake-speech";
import {
  PRESS,
  highlightedLabel,
  hold,
  keyLetters,
  longHold,
  openApp,
  scanTo,
  tap,
  wait,
  wake,
} from "./helpers/switch";

/**
 * Suggestions and shorthand, driven with Space keydown and keyup only, on the fake clock.
 */

const key = (page: Page, letters: string) => keyLetters(page, letters);

const menuLabels = (page: Page) => page.locator('[data-testid="menu-item"] .action-menu__label');
const pills = (page: Page) => page.locator('[data-testid="suggestion-pill"]:not([hidden])');
const messageText = (page: Page) =>
  page.getByTestId("message-text").evaluate((el) => el.textContent);

async function wordListReady(page: Page): Promise<void> {
  // The index is built one step per animation frame; frames advance with the fake clock.
  for (let i = 0; i < 20; i++) {
    if ((await page.getByTestId("compose").getAttribute("data-word-list")) === "ready") return;
    await wait(page, 50);
  }
  await expect(page.getByTestId("compose")).toHaveAttribute("data-word-list", "ready");
}

test.describe("Compose: suggestions and shorthand", () => {
  test('keys WTR, accepts the expansion from the menu, and the message reads "Water "', async ({
    page,
  }) => {
    await installFakeSpeech(page);
    await openApp(page);
    await wake(page);
    await key(page, "WTR");
    expect(await messageText(page)).toBe("Wtr");
    await expect(pills(page).first()).toHaveText("wtr\u2192Water, shorthand");

    await longHold(page);
    await expect(page.getByTestId("action-menu")).toBeVisible();
    await expect(highlightedLabel(page)).toHaveText("wtr \u2192 Water");
    await hold(page);

    // textContent keeps the trailing space, so this checks exactly one space after the word.
    expect(await messageText(page)).toBe("Water ");
    await expect(page.getByTestId("action-menu")).toHaveCount(0);
  });

  test('keys WTR, waits out the full word pause, and still accepts "Water" in place of wtr', async ({
    page,
  }) => {
    await installFakeSpeech(page);
    await openApp(page);
    await wake(page);
    await key(page, "WTR");
    // At least the full configured word pause (2,160 ms) since the last release: the letter
    // pause already waited 1,220 ms, and PRESS.wordPause adds 2,400 ms more.
    await wait(page, PRESS.wordPause);
    expect(await messageText(page)).toBe("Wtr ");
    await expect(pills(page).first()).toHaveText("wtr\u2192Water, shorthand");

    await longHold(page);
    await expect(page.getByTestId("action-menu")).toBeVisible();
    await expect(highlightedLabel(page)).toHaveText("wtr \u2192 Water");
    await hold(page);

    expect(await messageText(page)).toBe("Water ");
    await expect(page.getByTestId("action-menu")).toHaveCount(0);
  });

  test("accepts another suggestion: tap to the second, then hold", async ({ page }) => {
    await installFakeSpeech(page);
    await openApp(page);
    await wake(page);
    await wordListReady(page);
    await key(page, "WA");
    await expect(pills(page)).toHaveText(["Was", "Way", "Want"]);
    await longHold(page);
    await expect(highlightedLabel(page)).toHaveText("Was");
    await tap(page);
    await expect(highlightedLabel(page)).toHaveText("Way");
    await hold(page);
    expect(await messageText(page)).toBe("Way ");
  });

  test("Clear learned words: Cancel and a long hold keep them, the confirm item clears them", async ({
    page,
  }) => {
    // About 100 presses on the dev server's React development build: 25 s on an idle 8-core
    // machine before and after offline-and-deploy, so it hit the 30 s default under load.
    // The timeout is the only thing changed; every step and assertion is the same.
    test.slow();
    await installFakeSpeech(page);
    await openApp(page);
    await wake(page);
    await wordListReady(page);

    // Before anything is spoken, the list ranks "number" above "nurse".
    await key(page, "NU");
    await expect(pills(page).first()).toHaveText("Number");
    await longHold(page);
    await scanTo(page, "Clear message");
    await hold(page);
    await tap(page);
    await hold(page);

    // Speak "Need nurse": key NEED, add a space from the menu, key NURSE, choose Speak.
    await key(page, "NEED");
    await longHold(page);
    await scanTo(page, "Space");
    await hold(page);
    await key(page, "NURSE");
    await longHold(page);
    await scanTo(page, "Speak");
    await hold(page);
    expect(await spokenTexts(page)).toEqual(["Need nurse"]);

    // Spoken once, "nurse" now comes first for "NU".
    await key(page, "NU");
    await expect(pills(page).first()).toHaveText("Nurse");

    // Cancel keeps the learned words.
    await longHold(page);
    await scanTo(page, "Clear learned words");
    await hold(page);
    await expect(menuLabels(page)).toHaveText(["Cancel", "Clear learned words"]);
    await expect(highlightedLabel(page)).toHaveText("Cancel");
    await hold(page);
    await expect(highlightedLabel(page)).toHaveText("Clear learned words");
    // A long hold during the question also keeps them.
    await hold(page);
    await longHold(page);
    await expect(page.getByTestId("action-menu")).toBeVisible();
    await longHold(page);
    await expect(page.getByTestId("action-menu")).toHaveCount(0);
    await expect(pills(page).first()).toHaveText("Nurse");

    // Confirm clears them, and says so until the next press.
    await longHold(page);
    await scanTo(page, "Clear learned words");
    await hold(page);
    await tap(page);
    await hold(page);
    await expect(page.getByTestId("status")).toHaveText("Learned words cleared");
    await wait(page, 30_000);
    await expect(page.getByTestId("status")).toHaveText("Learned words cleared");
    await expect(pills(page).first()).toHaveText("Number");
  });

  test("when the word list cannot load, shorthand still works and the log says why", async ({
    page,
  }) => {
    await page.route("**/word-list*", (route) => route.abort());
    await installFakeSpeech(page);
    await openApp(page);
    await wake(page);
    await key(page, "TY");
    await expect(page.getByTestId("compose")).toHaveAttribute("data-word-list", "failed");
    await expect(pills(page)).toHaveText(["ty\u2192Thank you, shorthand"]);
    await expect(page.getByTestId("word-list-unavailable")).toHaveText(
      "Word suggestions are not available on this device",
    );
  });

  test("keys normally while the word list is still loading", async ({ page }) => {
    let release: () => void = () => {};
    const released = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route("**/word-list*", async (route) => {
      await released;
      await route.continue();
    });
    await installFakeSpeech(page);
    await openApp(page);
    await wake(page);
    await expect(page.getByTestId("compose")).toHaveAttribute("data-word-list", "loading");
    await key(page, "E");
    await expect(page.getByTestId("message-text")).toHaveText("E");
    await expect(page.getByTestId("compose")).toHaveAttribute("data-word-list", "loading");
    release();
    await wordListReady(page);
  });

  test.describe("at 360 by 640", () => {
    test.use({ viewport: { width: 360, height: 640 } });

    test("three suggestions keep the layout still and the menu fits above the key", async ({
      page,
    }) => {
      await installFakeSpeech(page);
      await openApp(page);
      await wake(page);
      await wordListReady(page);
      const emptyBox = await page.getByTestId("suggestions").boundingBox();

      await key(page, "TH");
      await expect(pills(page)).toHaveText(["The", "That", "They"]);
      expect(await page.getByTestId("suggestions").boundingBox()).toEqual(emptyBox);
      const metrics = await pills(page).evaluateAll((nodes) =>
        nodes.map((n) => ({
          fits: n.scrollWidth <= n.clientWidth,
          font: Number.parseFloat(getComputedStyle(n).fontSize),
        })),
      );
      for (const m of metrics) {
        expect(m.fits).toBe(true);
        expect(m.font).toBeGreaterThanOrEqual(22);
      }

      await longHold(page);
      // Three suggestions, then Space, Delete, Speak, Phrases, Clear message, Clear learned
      // words, More, Alarm, Close (settings-and-learn Requirement 8.1 added More; was 11).
      await expect(menuLabels(page)).toHaveCount(12);
      const fit = await page.evaluate(() => {
        const items = [...document.querySelectorAll('[data-testid="menu-item"]')];
        const last = items[items.length - 1] as HTMLElement;
        const menu = document.querySelector('[data-testid="action-menu"]') as HTMLElement;
        const controls = document.querySelector(".compose__controls") as HTMLElement;
        return {
          lastBottom: last.getBoundingClientRect().bottom,
          menuBottom: menu.getBoundingClientRect().bottom,
          controlsTop: controls.getBoundingClientRect().top,
          menuScroll: menu.scrollHeight - menu.clientHeight,
        };
      });
      expect(fit.lastBottom).toBeLessThanOrEqual(fit.controlsTop);
      expect(fit.lastBottom).toBeLessThanOrEqual(fit.menuBottom);
      expect(fit.menuScroll).toBeLessThanOrEqual(0);
      const keyBox = await page.getByRole("button", { name: /^Key/ }).boundingBox();
      expect(keyBox?.height ?? 0).toBeGreaterThanOrEqual(640 / 3 - 1);
    });
  });
});
