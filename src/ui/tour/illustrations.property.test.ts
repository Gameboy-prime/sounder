import { describe, expect, it } from "vitest";
import { describeSceneProperties } from "../shared/scene-test-helpers";
import { TOUR_CARD_COUNT } from "./tour-cards";
import { ILLUSTRATIONS } from "./illustrations";

const NAMES = ["One button", "Tap and hold", "Pause", "Menu"] as const;

ILLUSTRATIONS.forEach((illustration, i) => {
  describeSceneProperties(`Tour illustration ${i + 1} (${NAMES[i]})`, illustration.timeline);
});

describe("the tour illustrations", () => {
  it("has one for each card, each with a sentence for a screen reader", () => {
    expect(ILLUSTRATIONS).toHaveLength(TOUR_CARD_COUNT);
    for (const illustration of ILLUSTRATIONS) {
      expect(illustration.label.length).toBeGreaterThan(20);
      expect(illustration.parts.length).toBeGreaterThan(0);
    }
  });

  it("shows the meter past the dot zone and the tree with E and T next on card 2", () => {
    const frame = ILLUSTRATIONS[1]?.timeline.completedFrame;
    expect(frame?.holdMs).toBeGreaterThan(480);
    expect(frame?.treePath).toEqual([]);
  });

  it("shows four dots, H and a suggestion on card 3", () => {
    const frame = ILLUSTRATIONS[2]?.timeline.completedFrame;
    expect(frame?.tape[0]?.elements).toHaveLength(4);
    expect(frame?.tape[0]?.letter).toBe("H");
    expect(frame?.message).toBe("H");
    expect(frame?.suggestion).toBe("Hello");
  });

  it("highlights Speak and shows the line said on card 4", () => {
    const frame = ILLUSTRATIONS[3]?.timeline.completedFrame;
    expect(frame?.menuHighlight).toBe("Speak");
    expect(frame?.spokenLine).toBe("Hello");
  });
});
