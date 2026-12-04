#!/usr/bin/env node
/**
 * Link-preview image: public/og-image.png, 1200 by 630 pixels, at most 300 kB.
 *
 *   npm run build && node tools/media/og-image.mjs
 *
 * One real picture of Compose (1280 by 800, Telegraph, a message half written) scaled to fit,
 * with the wordmark and tagline, all at least 60 px from every edge. The image is for crawlers
 * (index.html names it), so vite.config.ts keeps it out of the offline precache.
 * Exit 0 on success, 1 with a message on a failure.
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  MediaError,
  ROOT,
  TAGLINE,
  captureCompose,
  dataUrl,
  launchChromium,
  readTokens,
  renderPicture,
  startPreview,
} from "./capture.mjs";

const PREVIEW_SIZE = { width: 1200, height: 630 };
const MAX_BYTES = 300 * 1000;
const LAPTOP = { width: 1280, height: 800 };
const MARGIN = 60;

function stageHtml(laptop) {
  const { paper } = readTokens();
  const width = 600;
  const height = (width * LAPTOP.height) / LAPTOP.width;
  const left = PREVIEW_SIZE.width - MARGIN - width;
  const top = (PREVIEW_SIZE.height - height) / 2;
  return (
    `<h1 style="position:absolute;left:${MARGIN}px;top:200px;margin:0;font-family:Fraunces,serif;` +
    `font-weight:600;font-size:96px;line-height:1;color:${paper}">Sounder</h1>` +
    `<p style="position:absolute;left:${MARGIN + 3}px;top:316px;width:${left - MARGIN * 2}px;margin:0;` +
    `font-family:'Atkinson Hyperlegible',sans-serif;font-size:32px;line-height:1.25;color:${paper}">${TAGLINE}</p>` +
    `<img class="shot" alt="" src="${dataUrl(laptop)}" ` +
    `style="left:${left}px;top:${top}px;width:${width}px;height:${height}px">`
  );
}

async function main() {
  const preview = await startPreview();
  const browser = await launchChromium();
  try {
    const laptop = await captureCompose(browser, preview.url, LAPTOP);
    const png = await renderPicture(browser, { ...PREVIEW_SIZE, body: stageHtml(laptop) });
    if (png.length > MAX_BYTES) {
      throw new MediaError(`The preview image is ${png.length} bytes; the limit is ${MAX_BYTES}.`);
    }
    writeFileSync(join(ROOT, "public", "og-image.png"), png);
    console.log(
      `og-image: wrote public/og-image.png (${PREVIEW_SIZE.width}x${PREVIEW_SIZE.height}, ${png.length} bytes).`,
    );
  } finally {
    await browser.close();
    await preview.stop();
  }
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(`og-image: ${error instanceof MediaError ? error.message : error}`);
    process.exit(1);
  },
);
