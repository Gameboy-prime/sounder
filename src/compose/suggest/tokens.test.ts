import { describe, expect, it } from "vitest";
import {
  checkShorthandEntry,
  currentToken,
  endsSentence,
  finishedWord,
  normaliseWord,
  previousWord,
  suggestMode,
} from "./tokens";

describe("tokens", () => {
  it("an empty message has an empty token and mode", () => {
    expect(currentToken("")).toBe("");
    expect(previousWord("")).toBeNull();
    expect(suggestMode("")).toBe("empty");
  });

  it("a trailing space gives next-word mode and the previous word", () => {
    expect(currentToken("I need ")).toBe("");
    expect(previousWord("I need ")).toBe("need");
    expect(suggestMode("I need ")).toBe("next-word");
  });

  it("the token is the text after the last space", () => {
    expect(currentToken("I need u")).toBe("u");
    expect(previousWord("I need u")).toBeNull();
    expect(suggestMode("I need u")).toBe("completion");
  });

  it("finds the Finished_Word only after a space and only for Word_Characters", () => {
    expect(finishedWord("Wtr ")).toBe("Wtr");
    expect(finishedWord("I need wtr ")).toBe("wtr");
    expect(finishedWord("wtr, ")).toBeNull();
    expect(finishedWord("Done. ")).toBeNull();
    expect(finishedWord("Wtr")).toBeNull();
    expect(finishedWord("")).toBeNull();
  });

  it("normalises words", () => {
    expect(normaliseWord("Water,")).toBe("water");
    expect(normaliseWord("\"Don't!\"")).toBe("don't");
    expect(normaliseWord("911")).toBe("");
  });

  it("finds sentence ends", () => {
    expect(endsSentence('done."')).toBe(true);
    expect(endsSentence("why?")).toBe(true);
    expect(endsSentence("stop!)")).toBe(true);
    expect(endsSentence("hi,")).toBe(false);
    expect(endsSentence("hi")).toBe(false);
  });

  it("checks shorthand entries and names each error", () => {
    expect(checkShorthandEntry("ty", "thank you")).toBeNull();
    expect(checkShorthandEntry("", "thank you")).toBe("empty-key");
    expect(checkShorthandEntry("a b", "x")).toBe("key-not-word-characters");
    expect(checkShorthandEntry("x1", "x")).toBe("key-not-word-characters");
    expect(checkShorthandEntry("ty", "")).toBe("empty-expansion");
    expect(checkShorthandEntry("ty", "thank  you")).toBe("expansion-not-words");
    expect(checkShorthandEntry("ty", "thanks!")).toBe("expansion-not-words");
  });
});
