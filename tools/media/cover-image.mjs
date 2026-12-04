#!/usr/bin/env node
/**
 * Cover image: docs/media/cover.png, 1500 by 1000 pixels.
 *
 *   npm run build && node tools/media/cover-image.mjs
 *
 * Two real pictures of the running app in the Telegraph theme: Compose on a laptop (1280 by
 * 800) with a message half written, and the first tour card on a phone (390 by 844). They sit
 * on the ink background beside the wordmark and tagline, scaled only by the browser, never
 * cropped, with a plain rounded border and a soft shadow, and at least 40 px from every edge.
 * Run twice, it makes the same picture. Exit 0 on success, 1 with a message on a failure.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  MediaError,
  ROOT,
  TAGLINE,
  captureCompose,
  captureTourCard,
  dataUrl,
  launchChromium,
  readTokens,
  renderPicture,
  startPreview,
} from "./capture.mjs";

const COVER_SIZE = { width: 1500, height: 1000 };
const LAPTOP = { width: 1280, height: 800 };
const PHONE = { width: 390, height: 844 };

/** Where each picture sits, in CSS pixels of the 1500 by 1000 stage. */
const LAPTOP_BOX = { left: 80, top: 330, width: 960 };
const PHONE_BOX = { left: 1120, top: 270, height: 660 };

function stageHtml(laptop, phone) {
  const { paper } = readTokens();
  const laptopHeight = (LAPTOP_BOX.width * LAPTOP.height) / LAPTOP.width;
  const phoneWidth = (PHONE_BOX.height * PHONE.width) / PHONE.height;
  return (
    `<h1 style="position:absolute;left:80px;top:80px;margin:0;font-family:Fraunces,serif;` +
    `font-weight:600;font-size:128px;line-height:1;color:${paper}">Sounder</h1>` +
    `<p style="position:absolute;left:84px;top:224px;margin:0;font-family:'Atkinson Hyperlegible',sans-serif;` +
    `font-size:40px;line-height:1.2;color:${paper}">${TAGLINE}</p>` +
    `<img class="shot" alt="" src="${dataUrl(laptop)}" ` +
    `style="left:${LAPTOP_BOX.left}px;top:${LAPTOP_BOX.top}px;width:${LAPTOP_BOX.width}px;height:${laptopHeight}px">` +
    `<img class="shot" alt="" src="${dataUrl(phone)}" ` +
    `style="left:${PHONE_BOX.left}px;top:${PHONE_BOX.top}px;width:${phoneWidth}px;height:${PHONE_BOX.height}px">`
  );
}

async function main() {
  const preview = await startPreview();
  const browser = await launchChromium();
  try {
    const laptop = await captureCompose(browser, preview.url, LAPTOP);
    const phone = await captureTourCard(browser, preview.url, PHONE);
    const png = await renderPicture(browser, { ...COVER_SIZE, body: stageHtml(laptop, phone) });
    const out = join(ROOT, "docs", "media", "cover.png");
    mkdirSync(join(ROOT, "docs", "media"), { recursive: true });
    writeFileSync(out, png);
    console.log(
      `cover-image: wrote docs/media/cover.png (${COVER_SIZE.width}x${COVER_SIZE.height}).`,
    );
  } finally {
    await browser.close();
    await preview.stop();
  }
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(`cover-image: ${error instanceof MediaError ? error.message : error}`);
    process.exit(1);
  },
);
