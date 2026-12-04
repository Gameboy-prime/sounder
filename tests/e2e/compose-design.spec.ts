import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { installFakeSpeech } from "./helpers/fake-speech";
import {
  PRESS,
  animationsSettled,
  keyLetters,
  keyPattern,
  longHold,
  openApp,
  press,
  wait,
  wake,
} from "./helpers/switch";

/**
 * The Compose design pass, checked with the switch key only (Space down and up).
 * Axe runs with colour contrast on at the three review sizes and in every theme.
 */

const SIZES = [
  { width: 360, height: 640 },
  { width: 390, height: 844 },
  { width: 1280, height: 800 },
] as const;

/** Runs axe over the whole page (colour contrast included) with real timers. */
async function axe(page: Page) {
  await page.clock.resume(); // axe uses timers
  await animationsSettled(page);
  const started = Date.now();
  const results = await new AxeBuilder({ page }).analyze();
  // The scan itself takes 0.7 s on an idle machine. It has its own budget, so a longer test
  // timeout for slow set-up (below) can never hide a scan, or an app, that became slower.
  expect(Date.now() - started, "the axe scan").toBeLessThan(AXE_BUDGET_MS);
  return results;
}

const AXE_BUDGET_MS = 10_000;

/** Time allowed to reach a state that needs many keyed letters (see `STATES`). */
const KEYING_TEST_TIMEOUT_MS = 90_000;

const AR = ".-.-."; // the Speak prosign

/** Each Compose state is reached from a fresh page with Space keydown and keyup only. */
const STATES: readonly {
  name: string;
  /**
   * True when reaching the state keys many letters. Each element is four round trips to the
   * browser, so "message and log" (about 300 of them) takes 6 s on an idle machine and 22 s
   * when eight workers share a loaded machine, against a 30 s default. Idle frames are pinned
   * by idle-frames.spec.ts and the scan by `AXE_BUDGET_MS`, so a real slowdown still fails.
   */
  keysManyLetters?: true;
  reach: (page: Page) => Promise<void>;
}[] = [
  { name: "empty", reach: async () => {} },
  {
    name: "mid-letter",
    reach: async (page) => {
      await press(page, PRESS.dot);
      await wait(page, PRESS.gap);
      await page.keyboard.down("Space");
      await page.clock.runFor(500);
      await page.keyboard.up("Space");
    },
  },
  {
    name: "message and log",
    keysManyLetters: true,
    reach: async (page) => {
      await keyLetters(page, "HI");
      await keyPattern(page, AR);
      await keyLetters(page, "OK");
      await keyPattern(page, AR);
      await keyLetters(page, "HI");
      await keyPattern(page, "..--");
      await keyLetters(page, "ME");
      await expect(page.getByTestId("message-text")).toContainText("Hi me");
    },
  },
  {
    name: "menu open",
    reach: async (page) => {
      await longHold(page);
      await expect(page.getByTestId("action-menu")).toBeVisible();
    },
  },
];

test.describe("Compose design: axe with colour contrast", () => {
  for (const { width, height } of SIZES) {
    test(`Welcome is clean at ${width}x${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await installFakeSpeech(page);
      await openApp(page);
      expect((await axe(page)).violations).toEqual([]);
    });

    for (const state of STATES) {
      test(`Compose "${state.name}" is clean at ${width}x${height}`, async ({ page }) => {
        if (state.keysManyLetters) test.setTimeout(KEYING_TEST_TIMEOUT_MS);
        await page.setViewportSize({ width, height });
        await installFakeSpeech(page);
        await openApp(page);
        await wake(page);
        await state.reach(page);
        expect((await axe(page)).violations).toEqual([]);
      });
    }
  }

  for (const theme of ["theme-high-contrast", "theme-paper"]) {
    test(`Compose is clean in ${theme} at 390x844`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await installFakeSpeech(page);
      await openApp(page);
      await wake(page);
      // The Settings screen that switches theme is a later spec, so apply the theme class directly.
      await page.evaluate((name) => document.documentElement.classList.add(name), theme);
      await keyLetters(page, "HI");
      await keyPattern(page, AR);
      await keyLetters(page, "OK");
      expect((await axe(page)).violations).toEqual([]);
    });
  }
});

test.describe("Compose design: layout", () => {
  test.beforeEach(async ({ page }) => {
    await installFakeSpeech(page);
  });

  for (const { width, height } of SIZES) {
    test(`does not scroll at ${width}x${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await openApp(page);
      await wake(page);
      await keyLetters(page, "HI");
      const overflow = await page.evaluate(() => {
        const root = document.documentElement;
        const compose = document.querySelector('[data-testid="compose"]') as HTMLElement;
        return {
          page: root.scrollHeight - root.clientHeight,
          compose: compose.scrollHeight - compose.clientHeight,
          sideways: root.scrollWidth - root.clientWidth,
        };
      });
      expect(overflow.page).toBeLessThanOrEqual(0);
      expect(overflow.compose).toBeLessThanOrEqual(0);
      expect(overflow.sideways).toBeLessThanOrEqual(0);
    });

    test(`menu and scrim leave the meter row and the key on top at ${width}x${height}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height });
      await openApp(page);
      await wake(page);
      await longHold(page);
      await expect(page.getByTestId("action-menu")).toBeVisible();
      await expect(page.getByTestId("action-menu-scrim")).toBeAttached();

      const key = await page.getByRole("button", { name: /^Key/ }).boundingBox();
      const menu = await page.getByTestId("action-menu").boundingBox();
      const meter = await page.getByRole("meter").boundingBox();
      if (!key || !menu || !meter) throw new Error("Missing a bounding box");
      const overlaps = (a: typeof key, b: typeof key) =>
        a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
      expect(overlaps(menu, key)).toBe(false);
      expect(overlaps(menu, meter)).toBe(false);

      // The topmost element at the centre of the key and of the meter is the control itself, not the scrim.
      const top = await page.evaluate(
        ([kx, ky, mx, my]) => ({
          key: document.elementFromPoint(kx ?? 0, ky ?? 0)?.closest(".brass-key") != null,
          meter: document.elementFromPoint(mx ?? 0, my ?? 0)?.closest(".hold-meter") != null,
        }),
        [key.x + key.width / 2, key.y + key.height / 2, meter.x + meter.width / 2, meter.y + 6],
      );
      expect(top).toEqual({ key: true, meter: true });
    });

    test(`a long message keeps the caret inside the message box at ${width}x${height}`, async ({
      page,
    }) => {
      test.setTimeout(KEYING_TEST_TIMEOUT_MS);
      await page.setViewportSize({ width, height });
      await openApp(page);
      await wake(page);
      await keyLetters(page, "E".repeat(40));
      const box = await page.getByTestId("message").boundingBox();
      const caret = await page.locator(".message__caret").boundingBox();
      if (!box || !caret) throw new Error("Missing a bounding box");
      expect(caret.y).toBeGreaterThanOrEqual(box.y - 1);
      expect(caret.y + caret.height).toBeLessThanOrEqual(box.y + box.height + 1);
      expect(await page.evaluate(() => document.documentElement.scrollTop)).toBe(0);
    });

    test(`the tree stays inside its box with the path lit past four elements at ${width}x${height}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height });
      await openApp(page);
      await wake(page);
      for (let i = 0; i < 5; i++) {
        await press(page, PRESS.dash);
        await wait(page, PRESS.gap);
      }
      await expect(page.locator('[data-path="-----"]')).toHaveAttribute("data-lit", "true");
      const svg = await page.getByTestId("morse-tree").boundingBox();
      if (!svg) throw new Error("Missing the tree box");
      const circles = await page.locator('[data-testid="tree-node"] circle').evaluateAll((nodes) =>
        nodes.map((n) => {
          const b = n.getBoundingClientRect();
          return { x: b.x, y: b.y, right: b.right, bottom: b.bottom };
        }),
      );
      for (const c of circles) {
        expect(c.x).toBeGreaterThanOrEqual(svg.x - 1);
        expect(c.y).toBeGreaterThanOrEqual(svg.y - 1);
        expect(c.right).toBeLessThanOrEqual(svg.x + svg.width + 1);
        expect(c.bottom).toBeLessThanOrEqual(svg.y + svg.height + 1);
      }
    });
  }
});
