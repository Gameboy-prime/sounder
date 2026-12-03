// @vitest-environment node
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { deflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { ICON_SET } from "../pwa-constants.mjs";
import { decodePng, readPngHeader } from "./png.mjs";

const ICONS_DIR = join(process.cwd(), "public", "icons");

/** Builds a PNG from raw filtered scanlines. The CRC is not checked by the reader, so it is zero. */
function makePng(width: number, height: number, colourType: number, scanlines: number[]): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    return Buffer.concat([length, Buffer.from(type, "latin1"), data, Buffer.alloc(4)]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = colourType;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(Buffer.from(scanlines))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

describe("committed Icon_Set", () => {
  for (const icon of ICON_SET) {
    it(`${icon.file} exists in public/icons/ at ${icon.size} x ${icon.size}`, () => {
      const path = join(ICONS_DIR, icon.file);
      expect(existsSync(path)).toBe(true);
      const header = readPngHeader(readFileSync(path));
      expect(header.width).toBe(icon.size);
      expect(header.height).toBe(icon.size);
    });
  }

  it("keeps the SVG source next to the PNGs", () => {
    expect(existsSync(join(ICONS_DIR, "icon.svg"))).toBe(true);
  });
});

describe("decodePng", () => {
  it("decodes RGBA scanlines with the Sub, Up, Average and Paeth filters", () => {
    // 2 x 4 RGBA. Every row decodes to pixel 0 = (10, 20, 30, 255), pixel 1 = (40, 50, 60, 128).
    const png = makePng(2, 4, 6, [
      1,
      10,
      20,
      30,
      255,
      30,
      30,
      30,
      129, // Sub: the second pixel stores the difference
      2,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0, // Up: identical to the row above
      3,
      5,
      10,
      15,
      128,
      15,
      15,
      15,
      193, // Average: floor((left + up) / 2); 128 - 191 wraps to 193
      4,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0, // Paeth: predicts the value above here
    ]);
    const { width, height, rgba } = decodePng(png);
    expect([width, height]).toEqual([2, 4]);
    const row = [10, 20, 30, 255, 40, 50, 60, 128];
    expect([...rgba]).toEqual([...row, ...row, ...row, ...row]);
  });

  it("expands RGB to opaque RGBA", () => {
    const { rgba } = decodePng(makePng(1, 1, 2, [0, 1, 2, 3]));
    expect([...rgba]).toEqual([1, 2, 3, 255]);
  });

  it("decodes a committed icon to the declared number of pixels", () => {
    const { width, height, rgba } = decodePng(readFileSync(join(ICONS_DIR, "favicon-32.png")));
    expect(rgba.length).toBe(width * height * 4);
  });

  it("throws on an unsupported colour type", () => {
    expect(() => decodePng(makePng(1, 1, 3, [0, 0]))).toThrow(/unsupported/);
  });

  it("throws on bytes that are not a PNG", () => {
    expect(() => readPngHeader(Buffer.from("not a png"))).toThrow(/signature/);
  });
});
