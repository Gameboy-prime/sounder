import { describe, expect, it } from "vitest";
import { extractLearning } from "./learn";

describe("extractLearning", () => {
  it("learns words and pairs from one sentence", () => {
    expect(extractLearning("I need water.")).toEqual({
      words: ["i", "need", "water"],
      pairs: [
        ["i", "need"],
        ["need", "water"],
      ],
    });
  });

  it("makes no pair across a full stop", () => {
    expect(extractLearning("Yes. No")).toEqual({ words: ["yes", "no"], pairs: [] });
    expect(extractLearning('He said "go." Then')).toEqual({
      words: ["he", "said", "go", "then"],
      pairs: [
        ["he", "said"],
        ["said", "go"],
      ],
    });
  });

  it("keeps the pair across a comma", () => {
    expect(extractLearning("hi, there")).toEqual({
      words: ["hi", "there"],
      pairs: [["hi", "there"]],
    });
  });

  it("skips tokens without a letter and breaks the chain there", () => {
    expect(extractLearning("call 911 now")).toEqual({ words: ["call", "now"], pairs: [] });
    expect(extractLearning("  ")).toEqual({ words: [], pairs: [] });
  });
});
