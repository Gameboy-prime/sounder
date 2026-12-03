import { describe, expect, it } from "vitest";
import { chunkForSpeech } from "./chunk";

describe("chunkForSpeech", () => {
  it("returns nothing for empty text", () => {
    expect(chunkForSpeech("   ")).toEqual([]);
  });
  it("keeps short text whole", () => {
    expect(chunkForSpeech("I need help.")).toEqual(["I need help."]);
  });
  it("prefers sentence boundaries", () => {
    expect(chunkForSpeech("Hello there. How are you today?", 20)).toEqual([
      "Hello there.",
      "How are you today?",
    ]);
  });
  it("falls back to word boundaries inside a long sentence", () => {
    expect(chunkForSpeech("one two three four five", 9)).toEqual(["one two", "three", "four five"]);
  });
  it("cuts a single word longer than the limit, because it cannot fit whole", () => {
    expect(chunkForSpeech("abcdefghij", 4)).toEqual(["abcd", "efgh", "ij"]);
  });
});
