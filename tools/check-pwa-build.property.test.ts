// @vitest-environment node
// Feature: offline-and-deploy, Property 6: The precache check reports exactly the missing Offline_Assets
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { missingFromPrecache, offlineAssets } from "./check-pwa-build.mjs";

const name = fc.stringMatching(/^[a-z0-9-]{1,8}$/);

/** Paths that match the Offline_Assets rules. */
const offlinePath = fc.oneof(
  fc.constant("index.html"),
  fc.constant("manifest.webmanifest"),
  fc.constant("icons/icon.svg"),
  name.map((n) => `assets/${n}.js`),
  name.map((n) => `assets/${n}.css`),
  name.map((n) => `assets/${n}.woff2`),
  name.map((n) => `icons/${n}.png`),
);

/** Near misses that must never be reported. */
const otherPath = fc.oneof(
  fc.constant("sw.js"),
  fc.constant(".vite/manifest.json"),
  name.map((n) => `workbox-${n}.js`),
  name.map((n) => `assets/${n}.woff`),
  name.map((n) => `icons/${n}.jpg`),
  name.map((n) => `icons/${n}.svg`).filter((p) => p !== "icons/icon.svg"),
  name.map((n) => `assets/sub/${n}.js`),
);

const isOffline = (path: string) =>
  /^(index\.html|manifest\.webmanifest|icons\/icon\.svg)$/.test(path) ||
  /^assets\/[^/]+\.(js|css|woff2)$/.test(path) ||
  /^icons\/[^/]+\.png$/.test(path);

describe("Property 6: the precache check reports exactly the missing Offline_Assets", () => {
  it("matches a model over random build outputs and precache subsets", () => {
    fc.assert(
      fc.property(
        fc.array(fc.oneof(offlinePath, otherPath), { maxLength: 40 }),
        fc.infiniteStream(fc.boolean()),
        fc.array(fc.oneof(offlinePath, otherPath), { maxLength: 10 }),
        (files, inPrecache, extraPrecache) => {
          const stream = inPrecache[Symbol.iterator]();
          const precache = [...files.filter(() => stream.next().value === true), ...extraPrecache];
          const missing = missingFromPrecache(offlineAssets(files), precache);

          const expected: string[] = [];
          for (const file of files) {
            if (isOffline(file) && !precache.includes(file) && !expected.includes(file))
              expected.push(file);
          }
          expect(missing).toEqual(expected);
          expect(new Set(missing).size).toBe(missing.length);
          expect(missing.some((file) => !isOffline(file))).toBe(false);
          const allCached = files.filter(isOffline).every((file) => precache.includes(file));
          expect(missing.length === 0).toBe(allCached);
        },
      ),
      { numRuns: 300 },
    );
  });
});
