import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { installFakeSpeech } from "./helpers/fake-speech";
import {
  hold,
  keyLetters,
  longHold,
  openApp,
  openFromMore,
  reachWelcomeChoices,
  scanTo,
  tap,
  wait,
  wake,
} from "./helpers/switch";

/**
 * One instrument: every screen shares the header, the row, the type step and the press feedback
 * of Compose, and none of the press-path motion is slow. Driven with Space keydown and keyup
 * only, on the fake clock, in Telegraph, at the two sizes the final-polish visual check uses.
 *
 * Reduced motion is switched on the way a device asks for it, through the system preference the
 * app follows until the operator chooses otherwise (the same class the Settings choice sets).
 */

const SIZES = [
  { width: 390, height: 844 },
  { width: 1280, height: 800 },
] as const;

/** The longest press-path transition or animation, and the longest delay, in ms. */
const MAX_PRESS_PATH_MS = 150;
const REDUCED_MS = 0.01;

const returningDevice = (page: Page) =>
  page.addInitScript(() =>
    localStorage.setItem("sounder:v1:welcome", JSON.stringify({ version: 1, chosen: "start" })),
  );

async function toCompose(page: Page): Promise<void> {
  await installFakeSpeech(page);
  await returningDevice(page);
  await openApp(page);
  await wake(page);
  await expect(page.getByTestId("compose")).toBeVisible();
}

/** The box of the first element matching `selector`, rounded to a tenth of a pixel. */
async function box(page: Page, selector: string) {
  const found = await page.locator(selector).first().boundingBox();
  if (!found) throw new Error(`${selector} is not on the screen`);
  const round = (value: number) => Math.round(value * 10) / 10;
  return {
    left: round(found.x),
    top: round(found.y),
    width: round(found.width),
    height: round(found.height),
  };
}

const style = (page: Page, selector: string, property: string) =>
  page
    .locator(selector)
    .first()
    .evaluate((element, name) => getComputedStyle(element).getPropertyValue(name), property);

/** Every duration or delay in a comma-separated computed value, in ms. */
const milliseconds = (value: string): number[] =>
  value.split(",").map((part) => {
    const text = part.trim();
    return text.endsWith("ms") ? Number.parseFloat(text) : Number.parseFloat(text) * 1000;
  });

for (const size of SIZES) {
  test.describe(`at ${size.width} by ${size.height}`, () => {
    test.use({ viewport: size });

    test("a menu row and a list row have the same height and type step", async ({ page }) => {
      await toCompose(page);
      await longHold(page);
      const menuRow = {
        height: (await box(page, ".action-menu__item")).height,
        fontSize: await style(page, ".action-menu__item", "font-size"),
      };
      await longHold(page);
      await openFromMore(page, "Settings");
      const listRow = {
        height: (await box(page, ".scan-item")).height,
        fontSize: await style(page, ".scan-item", "font-size"),
      };
      expect(menuRow).toEqual(listRow);
    });

    test("the highlighted menu row is always inside the menu, however long the list", async ({
      page,
    }) => {
      await toCompose(page);
      await longHold(page);
      const rows = await page.getByTestId("menu-item").count();
      for (let step = 0; step < rows; step++) {
        const inside = await page.evaluate(() => {
          const list = document.querySelector(".action-menu__list")?.getBoundingClientRect();
          const row = document.querySelector('[data-highlighted="true"]')?.getBoundingClientRect();
          return !!list && !!row && row.top >= list.top - 1 && row.bottom <= list.bottom + 1;
        });
        expect(inside, `row ${step + 1} of ${rows}`).toBe(true);
        await tap(page);
      }
    });

    test("the menu names its level in the label style of a screen", async ({ page }) => {
      await toCompose(page);
      await longHold(page);
      const menuLabel = await style(page, ".action-menu__title", "font-size");
      await longHold(page);
      await openFromMore(page, "Settings");
      await hold(page);
      const screenLabel = await style(page, ".switch-screen__eyebrow", "font-size");
      expect(menuLabel).toBe(screenLabel);
    });

    test("the header sits in the same place on Compose, Phrases, Settings, Learn and About", async ({
      page,
    }) => {
      await toCompose(page);
      const reference = await box(page, ".header");
      const titles: Awaited<ReturnType<typeof box>>[] = [];

      await longHold(page);
      await scanTo(page, "Phrases");
      await hold(page);
      await wait(page, 200);
      expect(await box(page, ".header")).toEqual(reference);
      titles.push(await box(page, ".switch-screen__heading"));
      await longHold(page);

      for (const label of ["Settings", "Learn", "About"] as const) {
        await openFromMore(page, label);
        expect(await box(page, ".header"), label).toEqual(reference);
        titles.push(await box(page, ".switch-screen__heading"));
        await longHold(page);
      }
      await openFromMore(page, "How it works");
      expect(await box(page, ".header"), "How it works").toEqual(reference);
      titles.push(await box(page, ".switch-screen__heading"));

      for (const title of titles) expect(title.top).toBeCloseTo(titles[0]?.top ?? 0, 0);
    });
  });

  test(`the Welcome choices keep the header and title in place at ${size.width} by ${size.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await installFakeSpeech(page);
    await openApp(page);
    await reachWelcomeChoices(page);
    const choices = {
      header: await box(page, ".header"),
      title: await box(page, ".switch-screen__heading"),
    };

    const second = await page.context().newPage();
    await second.setViewportSize(size);
    await toCompose(second);
    await longHold(second);
    await scanTo(second, "Phrases");
    await hold(second);
    await wait(second, 200);
    expect(choices.header).toEqual(await box(second, ".header"));
    expect(choices.title.top).toBeCloseTo((await box(second, ".switch-screen__heading")).top, 0);
  });
}

test.describe("press feedback is instant", () => {
  test("the key is down within one frame of the switch going down", async ({ page }) => {
    await toCompose(page);
    await page.keyboard.down("Space");
    await wait(page, 16);
    await expect(page.locator(".brass-key").first()).toHaveAttribute("data-pressed", "true");
    await page.keyboard.up("Space");
  });

  test("the key, the meter and the tape each move in 150 ms or less, with no delay", async ({
    page,
  }) => {
    await toCompose(page);
    await keyLetters(page, "E");
    await expect(page.getByTestId("tape-group")).toHaveCount(1);
    await page.keyboard.down("Space");
    await wait(page, 16);

    const read = async (selector: string) => ({
      durations: milliseconds(await style(page, selector, "transition-duration")),
      animations: milliseconds(await style(page, selector, "animation-duration")),
      delays: [
        ...milliseconds(await style(page, selector, "transition-delay")),
        ...milliseconds(await style(page, selector, "animation-delay")),
      ],
    });
    const parts: Record<string, Awaited<ReturnType<typeof read>>> = {
      "key (down)": await read(".brass-key--down"),
      "meter track": await read(".hold-meter__track"),
      "meter fill": await read(".hold-meter__fill"),
      "tape group": await read(".tape__group"),
    };
    await page.keyboard.up("Space");
    await wait(page, 16);
    parts["key (up)"] = await read(".brass-key");

    for (const [name, part] of Object.entries(parts)) {
      expect(Math.max(...part.durations, ...part.animations), name).toBeLessThanOrEqual(
        MAX_PRESS_PATH_MS,
      );
      expect(Math.max(...part.delays), name).toBe(0);
    }
  });
});

test.describe("with reduced motion", () => {
  test.use({ colorScheme: "dark", reducedMotion: "reduce" });

  test("the key, the meter and the tape change state with no interpolation", async ({ page }) => {
    await toCompose(page);
    await expect(page.locator("html")).toHaveClass(/motion-reduced/);
    await keyLetters(page, "E");
    await page.keyboard.down("Space");
    await wait(page, 16);
    for (const selector of [
      ".brass-key--down",
      ".hold-meter__track",
      ".hold-meter__fill",
      ".tape__group",
    ]) {
      const times = [
        ...milliseconds(await style(page, selector, "transition-duration")),
        ...milliseconds(await style(page, selector, "animation-duration")),
      ];
      expect(Math.max(...times), selector).toBeLessThanOrEqual(REDUCED_MS);
    }
    await page.keyboard.up("Space");
  });

  test("nothing animates on Compose, Phrases or the alarm after a letter, a spoken message and a lit path", async ({
    page,
  }) => {
    const running = () =>
      page.evaluate(() =>
        document
          .getAnimations()
          .filter((animation) => animation.playState === "running")
          .map((animation) => {
            const named = animation as Partial<CSSAnimation & CSSTransition>;
            const target = (animation.effect as KeyframeEffect | null)?.target;
            const where = target instanceof Element ? `${target.tagName}.${target.className}` : "?";
            return `${named.animationName ?? named.transitionProperty ?? "?"} on ${where}`;
          }),
      );

    await toCompose(page);
    await keyLetters(page, "E");
    await tap(page);
    await wait(page, 100);
    expect(await running(), "a lit path").toEqual([]);
    await wait(page, 1500);
    await longHold(page);
    await scanTo(page, "Speak");
    await hold(page);
    await wait(page, 400);
    expect(await running(), "Compose after a spoken message").toEqual([]);

    await longHold(page);
    await scanTo(page, "Phrases");
    await hold(page);
    await wait(page, 400);
    expect(await running(), "Phrases").toEqual([]);
    await longHold(page);

    await longHold(page);
    await scanTo(page, "Alarm");
    await hold(page);
    await expect(page.getByTestId("alarm-overlay")).toBeVisible();
    await wait(page, 400);
    expect(await running(), "the alarm").toEqual([]);
  });
});
