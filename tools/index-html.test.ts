// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { BASE_PATH, DEPLOYED_ORIGIN } from "./pwa-constants.mjs";

const html = readFileSync(join(import.meta.dirname, "..", "index.html"), "utf8");

/** The `content` of the first <meta> whose `name` or `property` is `key`, or null. */
function meta(key: string): string | null {
  const tags = html.match(/<meta\b[^>]*>/gs) ?? [];
  for (const tag of tags) {
    const named = new RegExp(`(?:name|property)="${key}"`).test(tag);
    if (named) return /content="([^"]*)"/.exec(tag)?.[1] ?? null;
  }
  return null;
}

describe("the link preview tags in index.html", () => {
  it("names the app in the preview title", () => {
    expect(meta("og:title")).toBe("Sounder");
  });

  it("describes the app in the preview the same way the page does", () => {
    const description = meta("description");
    expect(description).not.toBeNull();
    expect(meta("og:description")).toBe(description);
  });

  it("points the preview image at the deployed address under the base path", () => {
    expect(meta("og:image")).toBe(`${DEPLOYED_ORIGIN}${BASE_PATH}og-image.png`);
  });

  it("asks for the large image card", () => {
    expect(meta("twitter:card")).toBe("summary_large_image");
  });
});
