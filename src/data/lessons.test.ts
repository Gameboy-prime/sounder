import { describe, expect, it } from "vitest";
import { LESSONS } from "./lessons";
import { WORD_LIST_TEXT } from "./word-list";

const WORDS = new Set(WORD_LIST_TEXT.split("\n"));

describe("lessons", () => {
  it("introduce the letters by frequency, in six lessons", () => {
    expect(LESSONS.map((lesson) => lesson.letters.join(""))).toEqual([
      "ET",
      "AOIN",
      "SHRD",
      "LUCM",
      "WFGYPB",
      "VKJXQZ",
    ]);
  });

  it.each(LESSONS)("lesson $number practises only letters taught so far", (lesson) => {
    const taught = new Set(
      LESSONS.filter((l) => l.number <= lesson.number).flatMap((l) => l.letters),
    );
    for (const item of lesson.practice) {
      for (const letter of item.text.toUpperCase()) expect(taught).toContain(letter);
    }
  });

  it.each(LESSONS)("lesson $number practice words are real words from the word list", (lesson) => {
    for (const item of lesson.practice.filter((p) => p.kind === "word")) {
      expect(WORDS.has(item.text), item.text).toBe(true);
    }
  });

  it("marks lesson 1's second item as a drilling pair, the only one", () => {
    const pairs = LESSONS.flatMap((l) => l.practice.filter((p) => p.kind === "pair"));
    expect(pairs).toEqual([{ text: "et", kind: "pair" }]);
  });
});
