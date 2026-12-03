import { describe, expect, it } from "vitest";
import { buildWordIndex, createWordIndexBuilder } from "./word-index";

const TEXT = ["the", "water", "want", "was", "Water", "wat'er", "bad", "x1", "", "w", "watch"].join(
  "\n",
);
const index = buildWordIndex(TEXT, new Set(["bad"]));

describe("word index examples", () => {
  it("an empty token gives nothing", () => {
    expect(index.lookup("", 10)).toEqual([]);
  });

  it("a token with no match gives nothing", () => {
    expect(index.lookup("zz", 10)).toEqual([]);
    expect(index.lookup("q", 10)).toEqual([]);
  });

  it("a whole word is included by lookup, in frequency order", () => {
    expect(index.lookup("water", 10)).toEqual(["water"]);
    expect(index.lookup("wa", 10)).toEqual(["water", "want", "was", "wat'er", "watch"]);
    expect(index.lookup("wa", 2)).toEqual(["water", "want"]);
  });

  it("is case-insensitive", () => {
    expect(index.lookup("WaT", 10)).toEqual(["water", "wat'er", "watch"]);
  });

  it("drops repeats, non-words and blocklisted words, and ranks what is left", () => {
    expect(index.size).toBe(7);
    expect(index.rankOf("the")).toBe(0);
    expect(index.rankOf("w")).toBe(5);
    expect(index.rankOf("bad")).toBeUndefined();
    expect(index.rankOf("x1")).toBeUndefined();
    expect(index.lookup("w", 1)).toEqual(["water"]);
  });

  it("result() before the build finishes throws", () => {
    const builder = createWordIndexBuilder(TEXT, new Set());
    expect(builder.step(2)).toBe(false);
    expect(() => builder.result()).toThrow();
    while (!builder.step(2)) {
      // finish
    }
    expect(builder.result().size).toBe(8);
  });
});
