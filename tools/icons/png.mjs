/**
 * A minimal PNG reader in plain Node (node:zlib only), for the build check and its tests.
 * Never used by the app.
 *
 * - `readPngHeader(bytes)` reads the IHDR chunk: width, height, bit depth, colour type,
 *   interlace method.
 * - `decodePng(bytes)` decodes an 8-bit, non-interlaced RGB (colour type 2) or RGBA (colour
 *   type 6) image, which is what Chromium writes, into an RGBA buffer. Anything else throws.
 */
import { inflateSync } from "node:zlib";

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** Splits a PNG into its chunks. Throws if the bytes are not a PNG. */
function chunks(bytes) {
  const buffer = Buffer.from(bytes);
  if (buffer.length < 8 || !buffer.subarray(0, 8).equals(SIGNATURE)) {
    throw new Error("png: not a PNG file (bad signature)");
  }
  const result = [];
  let offset = 8;
  while (offset + 8 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString("latin1", offset + 4, offset + 8);
    const start = offset + 8;
    if (start + length + 4 > buffer.length) throw new Error(`png: chunk ${type} is truncated`);
    result.push({ type, data: buffer.subarray(start, start + length) });
    offset = start + length + 4; // skip the CRC
    if (type === "IEND") break;
  }
  return result;
}

/** Reads the IHDR chunk. */
export function readPngHeader(bytes) {
  const first = chunks(bytes)[0];
  if (!first || first.type !== "IHDR" || first.data.length < 13) {
    throw new Error("png: the first chunk is not a valid IHDR");
  }
  const data = first.data;
  return {
    width: data.readUInt32BE(0),
    height: data.readUInt32BE(4),
    bitDepth: data[8],
    colourType: data[9],
    interlace: data[12],
  };
}

function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  return pb <= pc ? b : c;
}

/** Decodes an 8-bit RGB or RGBA non-interlaced PNG into `{ width, height, rgba }`. */
export function decodePng(bytes) {
  const header = readPngHeader(bytes);
  const { width, height, bitDepth, colourType, interlace } = header;
  if (bitDepth !== 8 || (colourType !== 2 && colourType !== 6) || interlace !== 0) {
    throw new Error(
      `png: unsupported format (bit depth ${bitDepth}, colour type ${colourType}, interlace ${interlace}); ` +
        "only 8-bit non-interlaced RGB or RGBA is supported",
    );
  }
  const channels = colourType === 6 ? 4 : 3;
  const idat = Buffer.concat(
    chunks(bytes)
      .filter((chunk) => chunk.type === "IDAT")
      .map((chunk) => chunk.data),
  );
  const raw = inflateSync(idat);
  const stride = width * channels;
  if (raw.length < height * (stride + 1))
    throw new Error("png: image data is shorter than the header says");

  const pixels = Buffer.alloc(height * stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const src = y * (stride + 1) + 1;
    const out = y * stride;
    for (let x = 0; x < stride; x++) {
      const value = raw[src + x];
      const left = x >= channels ? pixels[out + x - channels] : 0;
      const up = y > 0 ? pixels[out - stride + x] : 0;
      const upLeft = y > 0 && x >= channels ? pixels[out - stride + x - channels] : 0;
      let decoded;
      switch (filter) {
        case 0:
          decoded = value;
          break;
        case 1:
          decoded = value + left;
          break;
        case 2:
          decoded = value + up;
          break;
        case 3:
          decoded = value + ((left + up) >> 1);
          break;
        case 4:
          decoded = value + paeth(left, up, upLeft);
          break;
        default:
          throw new Error(`png: unknown filter type ${filter} on row ${y}`);
      }
      pixels[out + x] = decoded & 0xff;
    }
  }

  if (channels === 4) return { width, height, rgba: pixels };
  const rgba = Buffer.alloc(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    rgba[i * 4] = pixels[i * 3];
    rgba[i * 4 + 1] = pixels[i * 3 + 1];
    rgba[i * 4 + 2] = pixels[i * 3 + 2];
    rgba[i * 4 + 3] = 255;
  }
  return { width, height, rgba };
}

/** The WCAG relative luminance of an `[r, g, b]` colour with 8-bit channels. */
function luminance([r, g, b]) {
  const linear = (channel) => {
    const value = channel / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

/** The WCAG contrast ratio, 1 to 21, between two `[r, g, b]` colours. */
export function contrastRatio(first, second) {
  const [lighter, darker] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
}
