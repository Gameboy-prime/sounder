import { describe, expect, it } from "vitest";
import { keyerFeedback } from "./keyer-feedback";
import type { KeyerFeedback } from "./keyer-feedback";

const AT = 1000;

describe("keyer feedback", () => {
  it("a committed letter plays the letter cue, pulses and is read out", () => {
    const expected: KeyerFeedback = { cue: "letter", announcement: "Letter W", pulse: true };
    expect(keyerFeedback({ type: "character", value: "W", timestamp: AT })).toEqual(expected);
  });

  it("a sequence that is no letter plays the rejected cue and says to try again", () => {
    expect(keyerFeedback({ type: "rejected", sequence: ["dot", "dot"], timestamp: AT })).toEqual({
      cue: "rejected",
      announcement: "Not a letter. Try again.",
      pulse: false,
    });
  });

  it("a keyed command plays the letter cue and names what it did", () => {
    expect(keyerFeedback({ type: "command", value: "cmd:delete-word", timestamp: AT })).toEqual({
      cue: "letter",
      announcement: "Deleted a word",
      pulse: false,
    });
  });

  it("keyed Speak leaves the words to what was spoken", () => {
    expect(keyerFeedback({ type: "command", value: "cmd:speak", timestamp: AT }).announcement).toBe(
      null,
    );
  });

  it("a word space makes no cue and says Space, so the status never keeps the word's suggestions", () => {
    expect(keyerFeedback({ type: "space", timestamp: AT })).toEqual({
      cue: null,
      announcement: "Space",
      pulse: false,
    });
  });

  it("an element makes no cue and says nothing", () => {
    const silent: KeyerFeedback = { cue: null, announcement: null, pulse: false };
    expect(
      keyerFeedback({ type: "element", value: "dot", sequence: ["dot"], timestamp: AT }),
    ).toEqual(silent);
  });
});
