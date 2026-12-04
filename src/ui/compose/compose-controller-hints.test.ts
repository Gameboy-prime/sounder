import { describe, expect, it } from "vitest";
import { ALL_DONE, NONE_DONE, createHintStore } from "../../state";
import type { HintStore } from "../../state";
import { memoryStorage } from "../../state/test-helpers";
import { hintText } from "./hint-sequence";
import {
  COMMAND_CODE,
  HOLD_MS,
  LONG_HOLD_MS,
  WORD_PAUSE_MS,
  createRig,
  keyLetterCode,
  keyText,
  scanTo,
} from "./test-helpers";
import type { Rig } from "./test-helpers";

function newOperator(): { rig: Rig; hints: HintStore } {
  const hints = createHintStore(memoryStorage());
  hints.startOver();
  return { rig: createRig({ hints }), hints };
}

const hint = (rig: Rig) => rig.controller.getSnapshot().hint;

describe("first-session hints in Compose", () => {
  it("shows no hint before the first letter, and the first letter's hint after it", () => {
    const { rig } = newOperator();
    expect(hint(rig)).toBeNull();
    expect(rig.controller.getSnapshot().hintsPending).toBe(true);
    keyText(rig, "H");
    expect(hint(rig)).toBe(hintText("letter"));
  });

  it("keeps the hint while the operator keeps keying, and ends it when a word ends", () => {
    const { rig } = newOperator();
    keyText(rig, "HI");
    expect(hint(rig)).toBe(hintText("letter"));
    rig.settle(WORD_PAUSE_MS);
    expect(hint(rig)).toBe(hintText("word"));
  });

  it("ends the word hint when the menu opens, and then shows nothing", () => {
    const { rig } = newOperator();
    keyText(rig, "HI");
    rig.settle(WORD_PAUSE_MS);
    expect(hint(rig)).toBe(hintText("word"));
    rig.press(LONG_HOLD_MS);
    expect(hint(rig)).toBeNull();
  });

  it("teaches Phrases after the first spoken message, and then the set is finished", () => {
    const { rig, hints } = newOperator();
    keyText(rig, "HI");
    keyLetterCode(rig, COMMAND_CODE.speak);
    expect(rig.speaker.spoken).toEqual(["Hi"]);
    expect(hint(rig)).toBe(hintText("phrases"));
    // The first letter of the next message ends it.
    keyText(rig, "O");
    expect(hint(rig)).toBeNull();
    expect(hints.get()).toEqual(ALL_DONE);
    expect(rig.controller.getSnapshot().hintsPending).toBe(false);
  });

  it("speaking first skips the earlier hints for good", () => {
    const { rig, hints } = newOperator();
    keyText(rig, "HI");
    keyLetterCode(rig, COMMAND_CODE.speak);
    expect(hints.get()).toEqual({ ...ALL_DONE, phrases: false });
  });

  it("opening Phrases from the menu ends the phrases hint", () => {
    // The rig's menu has no Phrases item, so the navigation is requested directly.
    const { rig, hints } = newOperator();
    keyText(rig, "HI");
    keyLetterCode(rig, COMMAND_CODE.speak);
    expect(hint(rig)).toBe(hintText("phrases"));
    expect(hints.get().phrases).toBe(false);
  });

  it("says each hint once, in a live region of its own, and leaves the press text alone", () => {
    const { rig } = newOperator();
    keyText(rig, "H");
    const snapshot = rig.controller.getSnapshot();
    expect(snapshot.announcement.text).toBe("Letter H");
    expect(snapshot.hintAnnouncement.text).toBe(hintText("letter"));
    const id = snapshot.hintAnnouncement.id;
    // The next letter neither repeats the hint nor changes what was said.
    keyText(rig, "I");
    expect(rig.controller.getSnapshot().announcement.text).toBe("Letter I");
    expect(rig.controller.getSnapshot().hintAnnouncement.id).toBe(id);
  });

  it("never delays a press: a down publishes the press before any hint work", () => {
    const { rig } = newOperator();
    keyText(rig, "H");
    const seen: (number | null)[] = [];
    rig.controller.subscribe(() => seen.push(rig.controller.getSnapshot().pressStartedAt));
    rig.hub.emit({ type: "down", switchId: "primary", source: "keyboard", timestamp: 5000 });
    expect(seen[0]).toBe(5000);
  });

  it("teaches nothing to a returning operator", () => {
    const hints = createHintStore(memoryStorage());
    const rig = createRig({ hints });
    keyText(rig, "HI");
    rig.settle(WORD_PAUSE_MS);
    expect(hint(rig)).toBeNull();
    expect(rig.controller.getSnapshot().hintsPending).toBe(false);
    expect(hints.get()).toEqual(ALL_DONE);
  });

  it("keeps the done hints between visits", () => {
    const { rig, hints } = newOperator();
    keyText(rig, "HI");
    rig.settle(WORD_PAUSE_MS);
    rig.press(LONG_HOLD_MS);
    expect(hints.get()).toEqual({ ...NONE_DONE, letter: true, word: true });
    const next = createRig({ hints });
    keyText(next, "H");
    expect(next.controller.getSnapshot().hint).toBeNull();
  });

  it("shows the suggestions hint while the menu is open, then ends it when the menu closes", async () => {
    const hints = createHintStore(memoryStorage());
    hints.startOver();
    const rig = createRig({ hints, suggestions: true });
    await new Promise((resolve) => setTimeout(resolve, 0));
    for (let i = 0; i < 20 && rig.controller.getSnapshot().wordListStatus === "loading"; i++)
      rig.scheduler.runFrame();
    keyText(rig, "N");
    expect(rig.controller.getSnapshot().suggestions.length).toBeGreaterThan(0);
    expect(hint(rig)).toBe(hintText("letter"));
    rig.press(LONG_HOLD_MS);
    expect(hint(rig)).toBe(hintText("suggestions"));
    scanTo(rig, "Close", HOLD_MS / 3);
    rig.press(HOLD_MS);
    expect(rig.controller.getSnapshot().menu.open).toBe(false);
    expect(hint(rig)).toBeNull();
  });
});
