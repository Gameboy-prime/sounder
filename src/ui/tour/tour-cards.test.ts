import { describe, expect, it } from "vitest";
import { pressWords } from "../shared/keyboard-detection";
import { cardAnnouncement, tourCard } from "./tour-cards";

const KEYBOARD = pressWords({ kind: "keyboard", codes: ["Space"] });
const OWN_KEY = pressWords({ kind: "keyboard", codes: ["KeyG"] });
const TOUCH = pressWords({ kind: "touch" });
const CONTROLLER = pressWords({ kind: "switch" });

function secondCardLine(press: typeof KEYBOARD): string | undefined {
  return tourCard(1, press)?.lines[0];
}

describe("the tour's second card names the control in use", () => {
  it("says the space bar with a keyboard", () => {
    expect(secondCardLine(KEYBOARD)).toBe("Press the space bar once for E. Hold it down for T.");
  });

  it("says the operator's own key", () => {
    expect(secondCardLine(OWN_KEY)).toContain("Press the G key once for E.");
  });

  it("says touch on a touch device", () => {
    expect(secondCardLine(TOUCH)).toBe("Touch the key once for E. Hold it down for T.");
  });

  it("says your switch for a game controller", () => {
    expect(secondCardLine(CONTROLLER)).toContain("Press your switch once for E.");
  });

  it("reads the same line aloud when the card shows", () => {
    expect(cardAnnouncement(1, TOUCH)).toContain("Touch the key once for E.");
  });

  it("leaves the other cards the same on every device", () => {
    for (const card of [0, 2, 3]) {
      expect(tourCard(card, TOUCH)).toEqual(tourCard(card, KEYBOARD));
    }
  });
});
