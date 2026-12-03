import { test } from "@playwright/test";
import { installFakeSpeech } from "./helpers/fake-speech";
import { SAFE_PAUSE, keyLetters, keyPattern, longHold, openApp, wait, wake } from "./helpers/switch";

/**
 * Regenerates the README screenshots in docs/screenshots/. It is skipped in the normal
 * end-to-end run (it rewrites files). Run it with `npm run screenshots`.
 *
 * Every state is reached with Space keydown and keyup only, on the fake clock, so the
 * screenshots are the same on every run.
 */
test.skip(!process.env["SCREENSHOTS"], "Run with npm run screenshots");

const SIZES = [
  { width: 360, height: 640 },
  { width: 390, height: 844 },
  { width: 1280, height: 800 },
] as const;

const AR = ".-.-."; // the Speak prosign
const SPACE = "..--";

for (const { width, height } of SIZES) {
  test(`screenshots at ${width}x${height}`, async ({ page }) => {
    const shot = async (name: string) => {
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: `docs/screenshots/${name}-${width}x${height}.png` });
    };

    await page.setViewportSize({ width, height });
    await installFakeSpeech(page);
    await openApp(page);
    await shot("welcome");

    await wake(page);
    await shot("compose-empty");

    // Two spoken messages, then a few words waiting to be spoken.
    await keyLetters(page, "HI", SAFE_PAUSE);
    await keyPattern(page, AR, SAFE_PAUSE);
    await keyLetters(page, "OK", SAFE_PAUSE);
    await keyPattern(page, AR, SAFE_PAUSE);
    await keyLetters(page, "HI", SAFE_PAUSE);
    await keyPattern(page, SPACE, SAFE_PAUSE);
    await keyLetters(page, "ME", SAFE_PAUSE);
    await shot("compose-message-and-log");

    // Mid-letter: one dot keyed, then the switch held into the dash zone.
    await page.keyboard.down("Space");
    await page.clock.runFor(120);
    await page.keyboard.up("Space");
    await wait(page, 120);
    await page.keyboard.down("Space");
    await page.clock.runFor(500);
    await shot("compose-mid-letter");
    await page.keyboard.up("Space");
    await wait(page, 2000);

    await longHold(page);
    await shot("compose-menu-open");
  });
}
