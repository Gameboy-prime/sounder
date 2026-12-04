// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { contrastRatio, decodePng } from "./png.mjs";

const FAVICON = join(process.cwd(), "public", "icons", "favicon-32.png");

type Rgb = [number, number, number];

describe("contrastRatio", () => {
  it("is 21 for black on white and 1 for a colour on itself", () => {
    expect(contrastRatio([0, 0, 0], [255, 255, 255])).toBeCloseTo(21, 5);
    expect(contrastRatio([120, 80, 40], [120, 80, 40])).toBeCloseTo(1, 5);
  });

  it("does not depend on which colour is named first", () => {
    expect(contrastRatio([184, 146, 58], [18, 16, 14])).toBe(
      contrastRatio([18, 16, 14], [184, 146, 58]),
    );
  });
});

describe("the favicon", () => {
  const { width, rgba } = decodePng(readFileSync(FAVICON));
  const pixel = (x: number, y: number): Rgb => {
    const at = (y * width + x) * 4;
    return [rgba[at] ?? 0, rgba[at + 1] ?? 0, rgba[at + 2] ?? 0];
  };

  it("shows the brass dot at 3 to 1 or better against the ground beside it", () => {
    // The dot is centred at (10, 16) in the 32 px icon; the pixel five above it is background.
    expect(contrastRatio(pixel(10, 16), pixel(10, 11))).toBeGreaterThanOrEqual(3);
  });

  it("shows the brass dash at 3 to 1 or better against the ground beside it", () => {
    // The dash spans x 15 to 25 at y 14 to 18; the pixel four above its middle is background.
    expect(contrastRatio(pixel(20, 16), pixel(20, 11))).toBeGreaterThanOrEqual(3);
  });
});
