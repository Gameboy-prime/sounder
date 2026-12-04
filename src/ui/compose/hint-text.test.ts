import { describe, expect, it } from "vitest";
import { ALL_DONE } from "../../state";
import { hintReduce, hintStart, hintText } from "./hint-sequence";

describe("the hint that says to hold names the control in use", () => {
  it("says the space bar by default", () => {
    expect(hintText("word")).toBe(
      "Hold the space bar until the meter reaches Menu to open the menu, then choose Speak",
    );
  });

  it("says the key on a touch device and your switch for a controller", () => {
    expect(hintText("word", "the key")).toContain("Hold the key until the meter reaches Menu");
    expect(hintText("word", "your switch")).toContain("Hold your switch until");
  });

  it("names no control in the hints that do not ask for a press", () => {
    for (const id of ["letter", "suggestions", "phrases"] as const) {
      expect(hintText(id, "the key")).toBe(hintText(id, "the space bar"));
    }
  });

  it("announces the hint in the same words as it shows", () => {
    const started = hintStart({ ...ALL_DONE, letter: false, word: false });
    const afterLetter = hintReduce(started, { type: "letter-committed" }, "the key").state;
    const step = hintReduce(afterLetter, { type: "word-ended" }, "the key");
    expect(step.announce).toBe(hintText("word", "the key"));
  });
});
