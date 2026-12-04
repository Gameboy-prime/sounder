// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { readPngHeader } from "../icons/png.mjs";

describe("the cover image", () => {
  it("is exactly 1500 by 1000 pixels", () => {
    const header = readPngHeader(readFileSync(join(process.cwd(), "docs", "media", "cover.png")));
    expect({ width: header.width, height: header.height }).toEqual({ width: 1500, height: 1000 });
  });
});
