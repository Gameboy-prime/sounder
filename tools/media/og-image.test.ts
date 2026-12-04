// @vitest-environment node
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { readPngHeader } from "../icons/png.mjs";

const PREVIEW = join(process.cwd(), "public", "og-image.png");

describe("the link-preview image", () => {
  it("is exactly 1200 by 630 pixels", () => {
    const header = readPngHeader(readFileSync(PREVIEW));
    expect({ width: header.width, height: header.height }).toEqual({ width: 1200, height: 630 });
  });

  it("is small enough for a link-preview crawler, at most 300 kB", () => {
    expect(statSync(PREVIEW).size).toBeLessThanOrEqual(300 * 1000);
  });
});
