import { describe, expect, it } from "vitest";
import { encode } from "../../engine";
import type { Element } from "../../engine";
import { keyingScreen, learnStatusSentence, statusText } from "./learn-views";
import type { KeyingView } from "./learn-views";
import { guideView } from "./learn-views";

const codeOf = (letter: string): readonly Element[] => encode(letter)[0] ?? [];

describe("the Learn status sentence", () => {
  it("says E is one dot and to tap once", () => {
    expect(learnStatusSentence("E", codeOf("E"))).toBe("E is one dot. Tap once.");
  });

  it("says T is one dash and to hold once", () => {
    expect(learnStatusSentence("T", codeOf("T"))).toBe("T is one dash. Hold once.");
  });

  it("counts a run of the same element", () => {
    expect(learnStatusSentence("I", codeOf("I"))).toBe("I is two dots. Tap twice.");
    expect(learnStatusSentence("H", codeOf("H"))).toBe("H is four dots. Tap four times.");
    expect(learnStatusSentence("O", codeOf("O"))).toBe("O is three dashes. Hold three times.");
  });

  it("names a mix in order, with the same order of presses", () => {
    expect(learnStatusSentence("A", codeOf("A"))).toBe(
      "A is a dot, then a dash. Tap once, then hold once.",
    );
    expect(learnStatusSentence("B", codeOf("B"))).toBe(
      "B is a dash, then three dots. Hold once, then tap three times.",
    );
  });

  it("never says the letter twice", () => {
    for (const letter of "ETIANMSURWDKGOHVFLPJBXCYZQ") {
      const sentence = learnStatusSentence(letter, codeOf(letter));
      expect(sentence.match(new RegExp(`\\b${letter}\\b`, "g"))).toHaveLength(1);
    }
  });

  it("is what the status line shows for a letter in the Guide, in place of 'Key E. E: dot'", () => {
    // Step 3 of the Guide asks for E.
    const view: KeyingView = {
      ...guideView("list"),
      state: { ...guideView("list").state, position: 2 },
    };
    const screen = keyingScreen(view, undefined);
    expect(screen.target?.letter).toBe("E");
    expect(statusText(screen)).toBe("E is one dot. Tap once.");
    expect(statusText(screen)).not.toContain("E: dot");
  });

  it("says the instruction for a dot or dash step, which has no letter", () => {
    const screen = keyingScreen(guideView("list"), undefined);
    expect(screen.target?.letter).toBeNull();
    expect(statusText(screen)).toBe("Make a dot: tap the switch and let go.");
  });
});
