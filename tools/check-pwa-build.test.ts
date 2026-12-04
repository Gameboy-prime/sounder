// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  checkHtmlUrls,
  checkIcon,
  checkManifest,
  checkThemeColor,
  nonRelativePrecache,
  precacheUrls,
} from "./check-pwa-build.mjs";
import { ICON_SET, THEME, manifestIcons } from "./pwa-constants.mjs";

const BASE = "/sounder/";
const ICONS_DIR = join(process.cwd(), "public", "icons");
const spec = (file: string) => {
  const found = ICON_SET.find((icon) => icon.file === file);
  if (!found) throw new Error(`no icon set entry ${file}`);
  return found;
};

const goodManifest = () => ({
  id: BASE,
  name: "Sounder",
  start_url: BASE,
  scope: BASE,
  theme_color: THEME,
  icons: manifestIcons(),
});

describe("checkManifest", () => {
  it("passes a correct manifest", () => {
    expect(checkManifest(goodManifest(), BASE)).toEqual([]);
  });

  it("reports a wrong start_url, scope and id", () => {
    const failures = checkManifest(
      { ...goodManifest(), start_url: "/", scope: "/", id: "/" },
      BASE,
    );
    expect(failures).toHaveLength(3);
    expect(failures.join("\n")).toMatch(/start_url/);
    expect(failures.join("\n")).toMatch(/scope/);
    expect(failures.join("\n")).toMatch(/id/);
  });

  it("reports a missing maskable icon and a wrong purpose", () => {
    const icons = manifestIcons();
    const withoutMaskable = icons.filter((icon) => !("purpose" in icon));
    expect(checkManifest({ ...goodManifest(), icons: withoutMaskable }, BASE)).toEqual([
      "icon icons/icon-maskable-512.png is missing",
    ]);
    const wrongPurpose = icons.map((icon) => ({ ...icon, purpose: "any" }));
    expect(checkManifest({ ...goodManifest(), icons: wrongPurpose }, BASE)).toHaveLength(3);
  });

  it("reports a wrong icon size", () => {
    const icons = manifestIcons().map((icon) =>
      icon.src === "icons/icon-512.png" ? { ...icon, sizes: "64x64" } : icon,
    );
    expect(checkManifest({ ...goodManifest(), icons }, BASE)).toEqual([
      "icon icons/icon-512.png has sizes 64x64, expected 512x512",
    ]);
  });

  it("reports any http or https URL", () => {
    expect(checkManifest({ ...goodManifest(), related: "https://example.com/" }, BASE)).toEqual([
      "contains an http: or https: URL",
    ]);
  });
});

describe("checkHtmlUrls", () => {
  it("passes URLs under the base", () => {
    expect(
      checkHtmlUrls(
        '<link href="/sounder/icons/icon.svg"><script src="/sounder/assets/a.js">',
        BASE,
      ),
    ).toEqual([]);
  });

  it("reports a root URL outside the base", () => {
    expect(checkHtmlUrls('<link rel="icon" href="/icons/icon.svg">', BASE)).toEqual([
      'href="/icons/icon.svg" is not under /sounder/',
    ]);
  });

  it("reports URLs to another origin", () => {
    expect(
      checkHtmlUrls(
        '<link href="https://fonts.example/x.css"><script src="//cdn.example/a.js">',
        BASE,
      ),
    ).toEqual([
      'href="https://fonts.example/x.css" points to another origin',
      'src="//cdn.example/a.js" points to another origin',
    ]);
  });
});

describe("checkThemeColor", () => {
  it("passes the Telegraph ink in any case and reports a missing or wrong colour", () => {
    expect(checkThemeColor('<meta name="theme-color" content="#12100e" />', THEME)).toEqual([]);
    expect(checkThemeColor('<meta name="description" content="x">', THEME)).toEqual([
      "has no theme-color meta element",
    ]);
    expect(checkThemeColor('<meta name="theme-color" content="#ffffff">', THEME)).toHaveLength(1);
  });
});

describe("precacheUrls", () => {
  it("reads every url entry from Workbox output", () => {
    const sw =
      'define(["./workbox-1"],function(e){e.precacheAndRoute([{url:"index.html",revision:"ab"},' +
      '{url:"assets/index-x.js",revision:null},{url:"manifest.webmanifest",revision:"cd"}],{})});';
    expect(precacheUrls(sw)).toEqual(["index.html", "assets/index-x.js", "manifest.webmanifest"]);
  });

  it("throws on text with no entries", () => {
    expect(() => precacheUrls("self.addEventListener('install', () => {});")).toThrow(
      /no precache entries/,
    );
  });

  it("reports precache entries that are not relative", () => {
    expect(nonRelativePrecache(["index.html", "/sounder/a.js", "https://x.example/b.js"])).toEqual([
      "/sounder/a.js",
      "https://x.example/b.js",
    ]);
  });
});

describe("checkIcon", () => {
  it("passes the committed maskable and apple-touch icons", () => {
    for (const file of [
      "icon-maskable-512.png",
      "apple-touch-icon.png",
      "icon-192.png",
      "favicon-32.png",
    ]) {
      expect(checkIcon(readFileSync(join(ICONS_DIR, file)), spec(file))).toEqual([]);
    }
  });

  /** A decoded, fully opaque image filled with THEME. */
  const filled = (size: number) => {
    const rgba = Buffer.alloc(size * size * 4);
    for (let i = 0; i < size * size; i++) rgba.set([0x12, 0x10, 0x0e, 255], i * 4);
    return { width: size, height: size, rgba };
  };

  it("fails an opaque icon with one transparent pixel", () => {
    const image = filled(180);
    image.rgba[3] = 254;
    expect(checkIcon(image, spec("apple-touch-icon.png"))).toEqual([
      "has 1 pixels that are not fully opaque",
    ]);
  });

  it("fails a maskable icon with one artwork pixel outside the safe zone", () => {
    const image = filled(512);
    image.rgba.set([0xb8, 0x92, 0x3a, 255], (5 * 512 + 5) * 4); // near a corner
    expect(checkIcon(image, spec("icon-maskable-512.png"))).toEqual([
      "has 1 artwork pixels outside the maskable safe zone",
    ]);
  });

  it("passes a maskable icon with artwork at the centre", () => {
    const image = filled(512);
    image.rgba.set([0xb8, 0x92, 0x3a, 255], (256 * 512 + 256) * 4);
    expect(checkIcon(image, spec("icon-maskable-512.png"))).toEqual([]);
  });

  it("fails an icon of the wrong size", () => {
    expect(checkIcon(filled(64), spec("icon-512.png"))).toEqual(["is 64 x 64, expected 512 x 512"]);
  });
});
