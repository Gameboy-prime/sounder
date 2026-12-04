/**
 * Shared constants for the PWA build: the base path Sounder is served under, the Telegraph
 * theme colour used by the manifest and icons, and the icon set table.
 *
 * Imported by vite.config.ts, tools/icons/generate-icons.mjs and tools/check-pwa-build.mjs,
 * so the base path and the icon list live in one place.
 */

/** GitHub Pages serves the app at https://gameboy-prime.github.io/sounder/. */
export const BASE_PATH = "/sounder/";

/**
 * The origin GitHub Pages serves from. Joined with BASE_PATH it gives the absolute address of
 * og-image.png, because link-preview crawlers do not resolve a relative og:image.
 */
export const DEPLOYED_ORIGIN = "https://gameboy-prime.github.io";

/** Telegraph theme ink (`--color-ink` in src/ui/theme.css). Theme and background colour. */
export const THEME = "#12100E";

/**
 * The icon set, every file in public/icons/ generated from public/icons/icon.svg.
 *
 * - `background`: "transparent" keeps the SVG's transparent corners; a colour fills every
 *   pixel first, so the icon is fully opaque (maskable and apple-touch icons).
 * - `manifest`: the manifest entry for this file, or null when it is linked from index.html only.
 */
export const ICON_SET = Object.freeze([
  Object.freeze({
    file: "icon-192.png",
    size: 192,
    background: "transparent",
    manifest: Object.freeze({ sizes: "192x192", type: "image/png", purpose: null }),
  }),
  Object.freeze({
    file: "icon-512.png",
    size: 512,
    background: "transparent",
    manifest: Object.freeze({ sizes: "512x512", type: "image/png", purpose: null }),
  }),
  Object.freeze({
    file: "icon-maskable-512.png",
    size: 512,
    background: THEME,
    manifest: Object.freeze({ sizes: "512x512", type: "image/png", purpose: "maskable" }),
  }),
  Object.freeze({
    file: "apple-touch-icon.png",
    size: 180,
    background: THEME,
    manifest: null,
  }),
  Object.freeze({
    file: "favicon-32.png",
    size: 32,
    background: "transparent",
    manifest: null,
  }),
]);

/** Manifest `icons` entries built from ICON_SET, with `src` relative to the manifest URL. */
export function manifestIcons() {
  return ICON_SET.filter((icon) => icon.manifest !== null).map((icon) => {
    const entry = {
      src: `icons/${icon.file}`,
      sizes: icon.manifest.sizes,
      type: icon.manifest.type,
    };
    return icon.manifest.purpose ? { ...entry, purpose: icon.manifest.purpose } : entry;
  });
}
