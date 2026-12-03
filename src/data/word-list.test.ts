import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { BLOCKLIST } from "./blocklist";
import { loadWordListText } from "./load-word-list";
import { WORD_LIST_TEXT } from "./word-list";

const words = WORD_LIST_TEXT.split("\n");
const allowlist = readFileSync(join(process.cwd(), "tools/word-list/allowlist.txt"), "utf8")
  .split("\n")
  .map((line) => line.trim())
  .filter((line) => line !== "" && !line.startsWith("#"));

describe("word list", () => {
  it("holds 8,000 to 12,000 words", () => {
    expect(words.length).toBeGreaterThanOrEqual(8_000);
    expect(words.length).toBeLessThanOrEqual(12_000);
  });

  it("holds lower-case words of Word_Characters, each once", () => {
    for (const word of words) expect(word, JSON.stringify(word)).toMatch(/^[a-z']+$/);
    expect(new Set(words).size).toBe(words.length);
  });

  it("starts with the most frequent words", () => {
    expect(words.slice(0, 3)).toEqual(["the", "to", "and"]);
    expect(words).toContain("water");
    expect(words).toContain("please");
  });

  it("contains no blocklist word, and no allowlisted word is blocked", () => {
    const blocked = new Set(BLOCKLIST);
    for (const word of words) expect(blocked.has(word), word).toBe(false);
    // Requirement 9.9: exactly these thirteen care and body words (stricter than the old count check).
    expect([...allowlist].sort()).toEqual([
      "anus",
      "butt",
      "escort",
      "genitals",
      "nipple",
      "nipples",
      "penis",
      "rectum",
      "sex",
      "suck",
      "sucks",
      "vagina",
      "vulva",
    ]);
    for (const word of allowlist) expect(blocked.has(word), word).toBe(false);
    expect(BLOCKLIST.every((w) => w === w.toLowerCase() && !w.includes(" "))).toBe(true);
  });

  it("contains the newly allowed words that the source list contains", () => {
    // Of anus, genitals, rectum, sex, vagina and vulva, only "sex" is in the source fiction list
    // (task 23.2, `--print word-list`).
    expect(words).toContain("sex");
  });

  it("loads lazily to the same text", async () => {
    await expect(loadWordListText()).resolves.toBe(WORD_LIST_TEXT);
  });
});
