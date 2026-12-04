import { expect, test } from "@playwright/test";
import { installFakeSpeech } from "./helpers/fake-speech";
import {
  hold,
  keyLetters,
  keyPattern,
  longHold,
  openApp,
  scanTo,
  wait,
  wake,
} from "./helpers/switch";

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
const SOS = "...---...";

for (const { width, height } of SIZES) {
  test(`screenshots at ${width}x${height}`, async ({ page }) => {
    const shot = async (name: string) => {
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: `docs/screenshots/${name}-${width}x${height}.png` });
    };

    await page.setViewportSize({ width, height });
    await installFakeSpeech(page);
    await openApp(page);

    await wake(page);
    await shot("compose-empty");

    // Two spoken messages, then a few words waiting to be spoken.
    await keyLetters(page, "HI");
    await keyPattern(page, AR);
    await keyLetters(page, "OK");
    await keyPattern(page, AR);
    await keyLetters(page, "HI");
    await keyPattern(page, SPACE);
    await keyLetters(page, "ME");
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

    // Phrases is reached from the open menu; a long hold comes back to Compose.
    await scanTo(page, "Phrases");
    await hold(page);
    await wait(page, 200);
    await shot("phrases");
    await longHold(page);
    await wait(page, 200);

    // Keyed SOS raises the alarm.
    await keyPattern(page, SOS);
    await expect(page.getByTestId("alarm-overlay")).toBeVisible();
    await shot("alarm");
  });
}
