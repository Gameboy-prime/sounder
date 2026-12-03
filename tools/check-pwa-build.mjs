#!/usr/bin/env node
/**
 * PWA build check, run by `npm run check:build` after `vite build` and the bundle budget.
 *
 * Checks dist/ for what offline use and the GitHub Pages path need:
 * - manifest.webmanifest: `id`, `start_url` and `scope` equal BASE_PATH; the Icon_Set entries
 *   are present and correct; no `http:` or `https:` URL.
 * - Icon_Set: every file is in dist/icons/ at its declared size; the maskable and apple-touch
 *   icons are fully opaque; the maskable icon's artwork lies inside the safe zone (a circle of
 *   radius 40 % of the width, centred).
 * - Precache: every Offline_Assets file is listed in dist/sw.js, and every entry is relative.
 * - index.html: every `href` and `src` is under BASE_PATH with no scheme or host, and the
 *   `theme-color` meta element is THEME.
 *
 * The check functions are pure and exported for tests. Exit 0: all pass. Exit 1: one line per
 * failure, naming the file.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { decodePng } from "./icons/png.mjs";
import { BASE_PATH, ICON_SET, THEME, manifestIcons } from "./pwa-constants.mjs";

/** Largest per-channel difference from THEME still counted as background. */
export const BACKGROUND_TOLERANCE = 8;
/** Safe-zone radius as a fraction of the icon width (W3C maskable icons). */
export const SAFE_ZONE_RADIUS = 0.4;

/** Every `url:"…"` precache entry in a Workbox-generated sw.js. Throws when none is found. */
export function precacheUrls(swSource) {
  const urls = [...swSource.matchAll(/url:\s*"([^"]+)"/g)].map((match) => match[1]);
  if (urls.length === 0) {
    throw new Error("no precache entries found; the precache list in sw.js could not be read");
  }
  return urls;
}

const OFFLINE_RULES = [
  /^index\.html$/,
  /^manifest\.webmanifest$/,
  /^assets\/[^/]+\.(js|css|woff2)$/,
  /^icons\/[^/]+\.png$/,
  /^icons\/icon\.svg$/,
];

/** The build-output files that must be precached, in input order without duplicates. */
export function offlineAssets(distFiles) {
  const seen = new Set();
  const result = [];
  for (const file of distFiles) {
    if (seen.has(file) || !OFFLINE_RULES.some((rule) => rule.test(file))) continue;
    seen.add(file);
    result.push(file);
  }
  return result;
}

/** The assets that are not in the precache, in input order without duplicates. */
export function missingFromPrecache(assets, precache) {
  const cached = new Set(precache);
  const seen = new Set();
  const result = [];
  for (const asset of assets) {
    if (cached.has(asset) || seen.has(asset)) continue;
    seen.add(asset);
    result.push(asset);
  }
  return result;
}

/** Precache entries that are not relative paths (a scheme, a host or a leading slash). */
export function nonRelativePrecache(precache) {
  return precache.filter((url) => /^[a-z][a-z0-9+.-]*:/i.test(url) || url.startsWith("/"));
}

/** Failures in a parsed web manifest. */
export function checkManifest(manifest, base) {
  const failures = [];
  for (const field of ["id", "start_url", "scope"]) {
    if (manifest?.[field] !== base)
      failures.push(`${field} is ${JSON.stringify(manifest?.[field])}, expected "${base}"`);
  }
  const icons = Array.isArray(manifest?.icons) ? manifest.icons : [];
  for (const expected of manifestIcons()) {
    const found = icons.find((icon) => icon?.src === expected.src);
    if (!found) {
      failures.push(`icon ${expected.src} is missing`);
      continue;
    }
    if (found.sizes !== expected.sizes)
      failures.push(`icon ${expected.src} has sizes ${found.sizes}, expected ${expected.sizes}`);
    if (found.type !== expected.type)
      failures.push(`icon ${expected.src} has type ${found.type}, expected ${expected.type}`);
    if ((found.purpose ?? null) !== (expected.purpose ?? null)) {
      failures.push(
        `icon ${expected.src} has purpose ${found.purpose ?? "(none)"}, expected ${expected.purpose ?? "(none)"}`,
      );
    }
  }
  if (/https?:/i.test(JSON.stringify(manifest))) failures.push("contains an http: or https: URL");
  return failures;
}

/** `href` and `src` values in an HTML file that have a scheme or host, or are not under base. */
export function checkHtmlUrls(html, base) {
  const failures = [];
  for (const match of html.matchAll(/\b(href|src)\s*=\s*["']([^"']*)["']/gi)) {
    const url = match[2];
    if (/^[a-z][a-z0-9+.-]*:/i.test(url) || url.startsWith("//"))
      failures.push(`${match[1]}="${url}" points to another origin`);
    else if (!url.startsWith(base)) failures.push(`${match[1]}="${url}" is not under ${base}`);
  }
  return failures;
}

/** A failure when the HTML has no `theme-color` meta element with the given colour. */
export function checkThemeColor(html, theme) {
  const meta = html.match(/<meta\s+name=["']theme-color["']\s+content=["']([^"']+)["']/i);
  if (!meta) return ["has no theme-color meta element"];
  return meta[1].toLowerCase() === theme.toLowerCase()
    ? []
    : [`theme-color is ${meta[1]}, expected ${theme}`];
}

function parseHex(hex) {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff];
}

/**
 * Failures for one Icon_Set file: wrong size; for opaque icons, any pixel with alpha below
 * 255; for the maskable icon, any pixel outside the safe zone that differs from THEME by more
 * than BACKGROUND_TOLERANCE. Takes PNG bytes, or an already decoded `{ width, height, rgba }`.
 */
export function checkIcon(png, spec) {
  const image = Buffer.isBuffer(png) || png instanceof Uint8Array ? decodePng(png) : png;
  const { width, height, rgba } = image;
  if (width !== spec.size || height !== spec.size) {
    return [`is ${width} x ${height}, expected ${spec.size} x ${spec.size}`];
  }
  const failures = [];
  if (spec.background !== "transparent") {
    let transparent = 0;
    for (let i = 3; i < rgba.length; i += 4) if (rgba[i] < 255) transparent++;
    if (transparent > 0) failures.push(`has ${transparent} pixels that are not fully opaque`);
  }
  if (spec.manifest?.purpose === "maskable") {
    const [r, g, b] = parseHex(THEME);
    const centre = width / 2;
    const radius = SAFE_ZONE_RADIUS * width;
    let outside = 0;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const dx = x + 0.5 - centre;
        const dy = y + 0.5 - centre;
        if (dx * dx + dy * dy <= radius * radius) continue;
        const i = (y * width + x) * 4;
        const diff = Math.max(
          Math.abs(rgba[i] - r),
          Math.abs(rgba[i + 1] - g),
          Math.abs(rgba[i + 2] - b),
        );
        if (diff > BACKGROUND_TOLERANCE) outside++;
      }
    }
    if (outside > 0) failures.push(`has ${outside} artwork pixels outside the maskable safe zone`);
  }
  return failures;
}

/** Every file under `dir`, as a path relative to it with "/" separators. */
function listFiles(dir) {
  const result = [];
  const walk = (current) => {
    for (const name of readdirSync(current)) {
      const path = join(current, name);
      if (statSync(path).isDirectory()) walk(path);
      else result.push(relative(dir, path).split(sep).join("/"));
    }
  };
  walk(dir);
  return result.sort();
}

export function main(root = process.cwd()) {
  const dist = join(root, "dist");
  const failures = [];
  const fail = (file, messages) => {
    for (const message of messages) failures.push(`${file}: ${message}`);
  };

  if (!existsSync(dist)) {
    console.error("check-pwa-build: dist/ is missing. Run npm run build first.");
    return 1;
  }
  const swPath = join(dist, "sw.js");
  if (!existsSync(swPath)) {
    console.error("check-pwa-build: dist/sw.js is missing.");
    return 1;
  }

  let precache = [];
  try {
    precache = precacheUrls(readFileSync(swPath, "utf8"));
  } catch (error) {
    fail("dist/sw.js", [error instanceof Error ? error.message : String(error)]);
  }
  if (precache.length > 0) {
    fail(
      "dist/sw.js",
      nonRelativePrecache(precache).map((url) => `precache entry ${url} is not a relative path`),
    );
    const files = listFiles(dist);
    fail(
      "dist/sw.js",
      missingFromPrecache(offlineAssets(files), precache).map((file) => `${file} is not precached`),
    );
  }

  const manifestPath = join(dist, "manifest.webmanifest");
  if (!existsSync(manifestPath)) fail("dist/manifest.webmanifest", ["is missing"]);
  else {
    try {
      fail(
        "dist/manifest.webmanifest",
        checkManifest(JSON.parse(readFileSync(manifestPath, "utf8")), BASE_PATH),
      );
    } catch (error) {
      fail("dist/manifest.webmanifest", [
        `could not be read: ${error instanceof Error ? error.message : String(error)}`,
      ]);
    }
  }

  const htmlPath = join(dist, "index.html");
  if (!existsSync(htmlPath)) fail("dist/index.html", ["is missing"]);
  else {
    const html = readFileSync(htmlPath, "utf8");
    fail("dist/index.html", [...checkHtmlUrls(html, BASE_PATH), ...checkThemeColor(html, THEME)]);
  }

  for (const icon of ICON_SET) {
    const path = join(dist, "icons", icon.file);
    if (!existsSync(path)) fail(`dist/icons/${icon.file}`, ["is missing"]);
    else {
      try {
        fail(`dist/icons/${icon.file}`, checkIcon(readFileSync(path), icon));
      } catch (error) {
        fail(`dist/icons/${icon.file}`, [error instanceof Error ? error.message : String(error)]);
      }
    }
  }

  for (const failure of failures) console.error(`check-pwa-build: ${failure}.`);
  if (failures.length === 0) {
    console.log(
      `PWA build check passed: ${precache.length} precache entries, manifest, Icon_Set and URLs under ${BASE_PATH}.`,
    );
  }
  return failures.length === 0 ? 0 : 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  process.exitCode = main();
}
