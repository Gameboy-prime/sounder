import { describe, expect, it } from "vitest";
import { DEFAULT_PHRASES } from "../data";
import {
  PHRASE_LIST_MAX,
  PHRASE_MAX_LENGTH,
  PHRASES_KEY,
  PHRASES_VERSION,
  addPhrase,
  addRejection,
  deletePhrase,
  migratePhrases,
  movePhraseUp,
  normalisePhrase,
  parsePhrases,
  phraseKey,
  restoreDefaultPhrases,
  serialisePhrases,
} from "./phrases";

const fullList = (): string[] =>
  Array.from({ length: PHRASE_LIST_MAX }, (_, i) => `Phrase ${i + 1}`);

describe("default phrases and constants", () => {
  it("are the nine Glossary phrases in order", () => {
    expect(DEFAULT_PHRASES).toEqual([
      "Yes",
      "No",
      "Thank you",
      "I need help",
      "I am in pain",
      "I am thirsty",
      "I need the bathroom",
      "Please wait",
      "I love you",
    ]);
    expect(restoreDefaultPhrases()).toEqual(DEFAULT_PHRASES);
    expect(restoreDefaultPhrases()).not.toBe(DEFAULT_PHRASES);
  });

  it("has the declared limits, key and version", () => {
    expect(PHRASE_MAX_LENGTH).toBe(120);
    expect(PHRASE_LIST_MAX).toBe(30);
    expect(PHRASES_KEY).toBe("sounder:v1:phrases");
    expect(PHRASES_VERSION).toBe(1);
  });
});

describe("normalisePhrase and phraseKey", () => {
  it("trims and collapses runs of spaces", () => {
    expect(normalisePhrase("  I  am   thirsty ")).toBe("I am thirsty");
    expect(normalisePhrase("a\t\nb")).toBe("a b");
    expect(phraseKey("  I  AM   Thirsty ")).toBe("i am thirsty");
  });
});

describe("addRejection and addPhrase", () => {
  it("rejects an empty text", () => {
    expect(addRejection(["Yes"], "   ")).toBe("empty");
    expect(addRejection([], "")).toBe("empty");
  });

  it('rejects "yes" as a duplicate of "Yes"', () => {
    const list = ["Yes", "No"];
    const result = addPhrase(list, "yes");
    expect(result).toEqual({ ok: false, list, reason: "duplicate" });
    expect(result.list).toBe(list);
    expect(addRejection(list, "  NO ")).toBe("duplicate");
  });

  it("rejects a 121-character text and accepts 120", () => {
    expect(addRejection([], "a".repeat(121))).toBe("too-long");
    expect(addRejection([], "a".repeat(120))).toBeNull();
    // Padding is trimmed before the length is measured.
    expect(addRejection([], `  ${"a".repeat(120)}  `)).toBeNull();
  });

  it("rejects any add to a 30-phrase list as full", () => {
    const list = fullList();
    expect(addPhrase(list, "Something new")).toEqual({ ok: false, list, reason: "full" });
  });

  it("gives the first reason when several apply", () => {
    const full = fullList();
    expect(addRejection(full, " ")).toBe("empty");
    const fullWithLong = [...full.slice(1), "x".repeat(120)];
    expect(addRejection(fullWithLong, "X".repeat(120))).toBe("duplicate");
    expect(addRejection(full, "y".repeat(121))).toBe("too-long");
  });

  it("appends the normalised text and reports its index", () => {
    const list = ["Yes"];
    const result = addPhrase(list, "  I  need  water ");
    expect(result).toEqual({ ok: true, list: ["Yes", "I need water"], index: 1 });
    expect(list).toEqual(["Yes"]);
  });
});

describe("movePhraseUp", () => {
  const list = ["A", "B", "C"];

  it("returns the same list at index 0 and outside the list", () => {
    for (const i of [0, -1, 3, 10, 1.5, Number.NaN]) expect(movePhraseUp(list, i)).toBe(list);
  });

  it("swaps with the entry above inside and at the end", () => {
    expect(movePhraseUp(list, 1)).toEqual(["B", "A", "C"]);
    expect(movePhraseUp(list, 2)).toEqual(["A", "C", "B"]);
    expect(list).toEqual(["A", "B", "C"]);
  });
});

describe("deletePhrase", () => {
  const list = ["A", "B", "C"];

  it("removes at index 0, inside and at the end", () => {
    expect(deletePhrase(list, 0)).toEqual(["B", "C"]);
    expect(deletePhrase(list, 1)).toEqual(["A", "C"]);
    expect(deletePhrase(list, 2)).toEqual(["A", "B"]);
    expect(list).toEqual(["A", "B", "C"]);
  });

  it("returns the same list outside the list", () => {
    for (const i of [-1, 3, 99, 0.5]) expect(deletePhrase(list, i)).toBe(list);
    const empty: string[] = [];
    expect(deletePhrase(empty, 0)).toBe(empty);
  });
});

describe("parsePhrases", () => {
  it("gives the defaults for undefined and a non-array phrases", () => {
    expect(parsePhrases(undefined)).toEqual(DEFAULT_PHRASES);
    expect(parsePhrases(null)).toEqual(DEFAULT_PHRASES);
    expect(parsePhrases("x")).toEqual(DEFAULT_PHRASES);
    expect(parsePhrases({ phrases: "x" })).toEqual(DEFAULT_PHRASES);
    expect(parsePhrases(["Yes"])).toEqual(DEFAULT_PHRASES);
  });

  it("gives an empty list for an empty array", () => {
    expect(parsePhrases({ phrases: [] })).toEqual([]);
  });

  it("keeps the valid entries of a mixed array, normalised and in order", () => {
    expect(
      parsePhrases({
        phrases: [
          "  Hello   there ",
          3,
          null,
          "",
          "   ",
          "a".repeat(121),
          "hello THERE",
          "Water",
          { x: 1 },
          "water ",
        ],
      }),
    ).toEqual(["Hello there", "Water"]);
  });

  it("keeps at most the first 30", () => {
    const many = Array.from({ length: 40 }, (_, i) => `P${i}`);
    expect(parsePhrases({ phrases: many })).toEqual(many.slice(0, 30));
  });

  it("round-trips through serialisePhrases and migratePhrases", () => {
    const list = ["Yes", "Call Anna"];
    expect(serialisePhrases(list)).toEqual({ phrases: ["Yes", "Call Anna"] });
    expect(parsePhrases(serialisePhrases(list))).toEqual(list);
    expect(migratePhrases({ phrases: ["  a ", "A"] }, 0)).toEqual(["a"]);
  });
});
