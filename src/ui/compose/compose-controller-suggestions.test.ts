import { describe, expect, it } from "vitest";
import { coreMenuItems } from "./menu-registry";
import type { MenuItem } from "./menu-registry";
import {
  COMMAND_CODE,
  IDEAL_RHYTHM,
  LETTER_PAUSE_MS,
  LONG_HOLD_MS,
  WORD_PAUSE_MS,
  createRig,
  codeOf,
  keyCode,
  keyLetterCode,
  keyText,
  menuLabels,
  scanTo,
} from "./test-helpers";
import type { Rig } from "./test-helpers";

/** "Next" in the menu at the ideal rhythm. */
const TAP_MS = IDEAL_RHYTHM.dotMs;
/** "Choose" in the menu at the ideal rhythm. */
const HOLD_MS = IDEAL_RHYTHM.dashMs;

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

/** Keys `text` at the ideal rhythm, so no letter pause runs into a word pause. */
const keyIdeal = (rig: Rig, text: string) => keyText(rig, text, IDEAL_RHYTHM);

async function readyRig(options?: Parameters<typeof createRig>[0]): Promise<Rig> {
  const rig = createRig({ suggestions: true, ...options });
  await flush();
  for (let i = 0; i < 20 && rig.controller.getSnapshot().wordListStatus === "loading"; i++)
    rig.scheduler.runFrame();
  expect(rig.controller.getSnapshot().wordListStatus).toBe("ready");
  return rig;
}

/** Opens the menu on Clear learned words and chooses it, so its confirmation shows. */
async function clearLearnedConfirmation(): Promise<{ rig: Rig; learned: () => number }> {
  const rig = await readyRig();
  rig.vocabulary?.learnFromSpoken("Need nurse");
  const learned = () => rig.vocabulary?.getView().learned.size ?? 0;
  expect(learned()).toBe(2);
  rig.press(LONG_HOLD_MS);
  scanTo(rig, "Clear learned words", TAP_MS);
  rig.press(HOLD_MS);
  return { rig, learned };
}

describe("compose controller: suggestions", () => {
  it("the status stops listing suggestions once the word pause commits the word and they clear", async () => {
    const rig = await readyRig({ suggestions: { wordList: "hi\nhim\nhis\nhimself" } });
    keyIdeal(rig, "Hi");
    expect(rig.controller.getSnapshot().suggestions.length).toBeGreaterThan(0);

    rig.settle(WORD_PAUSE_MS);
    const snapshot = rig.controller.getSnapshot();
    expect(snapshot.composer.message).toBe("Hi ");
    expect(snapshot.suggestions).toEqual([]);
    expect(snapshot.announcement.text).toBe("Space");
  });
  it("plays the letter cue by the time the suggestions for that letter are announced", async () => {
    const rig = await readyRig();
    keyCode(rig, codeOf("W"), IDEAL_RHYTHM);
    let letterCueHeard: boolean | null = null;
    rig.controller.subscribe(() => {
      const announced = rig.controller.getSnapshot().announcement.text;
      if (letterCueHeard === null && announced.includes("Suggestions:")) {
        letterCueHeard = rig.sound.calls.includes("letter");
      }
    });
    rig.sound.calls.length = 0;
    rig.settle(LETTER_PAUSE_MS);
    expect(letterCueHeard).toBe(true);
  });

  it("announces the letter, then the suggestions, in one update", async () => {
    const rig = await readyRig();
    keyIdeal(rig, "Wtr");
    expect(rig.controller.getSnapshot().composer.message).toBe("Wtr");
    expect(rig.controller.getSnapshot().announcement.text).toBe(
      "Letter R. Suggestions: wtr, shorthand for Water",
    );
    expect(rig.controller.getSnapshot().suggestions.map((s) => s.label)).toEqual([
      "wtr \u2192 Water",
    ]);
  });

  it("announces suggestions at most once per committed letter, and only on change", async () => {
    const rig = await readyRig();
    const texts: string[] = [];
    let lastId = -1;
    rig.controller.subscribe(() => {
      const a = rig.controller.getSnapshot().announcement;
      if (a.id !== lastId) {
        lastId = a.id;
        texts.push(a.text);
      }
    });
    keyIdeal(rig, "Wa");
    const withSuggestions = texts.filter((t) => t.includes("Suggestions:"));
    expect(withSuggestions).toEqual(["Letter W. Suggestions: Water, Want, Was"]);
    expect(texts.filter((t) => t.startsWith("Letter"))).toEqual([
      "Letter W. Suggestions: Water, Want, Was",
      "Letter A",
    ]);
  });

  it("opens the menu on the first suggestion and keeps the items frozen", async () => {
    const rig = await readyRig();
    keyIdeal(rig, "N");
    rig.press(LONG_HOLD_MS);
    const before = menuLabels(rig);
    expect(before.slice(0, 3)).toEqual(["Need", "Nurse", "Now"]);
    expect(before.slice(3)).toEqual([
      "Space",
      "Delete",
      "Speak",
      "Clear message",
      "Clear learned words",
      "Close",
    ]);
    expect(rig.controller.getSnapshot().menu.index).toBe(0);
    expect(rig.controller.getSnapshot().announcement.text).toBe("Menu open. Need");
    rig.vocabulary?.learnFromSpoken("Nap nap nap nap");
    expect(menuLabels(rig)).toEqual(before);
  });

  it("a stale accept leaves the message alone and says so", async () => {
    const rig = await readyRig();
    keyIdeal(rig, "W");
    rig.press(LONG_HOLD_MS);
    expect(menuLabels(rig)[0]).toBe("Water");
    // 120 spoken uses of an unlisted word outrank "water" (rank 1), so the frozen item is stale.
    for (let i = 0; i < 120; i++) rig.vocabulary?.learnFromSpoken("Wig wok wow");
    rig.press(HOLD_MS);
    const snapshot = rig.controller.getSnapshot();
    expect(snapshot.composer.message).toBe("W");
    expect(snapshot.menu.open).toBe(false);
    expect(snapshot.announcement.text).toBe("That suggestion no longer fits. Menu closed.");
  });

  it("accepting closes the menu, plays item chosen and adds one space", async () => {
    const rig = await readyRig();
    keyIdeal(rig, "Wtr");
    rig.press(LONG_HOLD_MS);
    expect(rig.controller.getSnapshot().menu.items[0]).toMatchObject({
      label: "wtr \u2192 Water",
      spokenLabel: "wtr, shorthand for Water",
    });
    rig.press(HOLD_MS);
    const snapshot = rig.controller.getSnapshot();
    expect(snapshot.composer.message).toBe("Water ");
    expect(snapshot.menu.open).toBe(false);
    expect(rig.sound.calls.at(-1)).toBe("itemChosen");
    // "Water " has no next-word history, so no suggestion text is added.
    expect(snapshot.announcement.text).toBe("wtr, shorthand for Water. Menu closed.");
  });

  it("learns only from spoken messages", async () => {
    const rig = await readyRig();
    const service = rig.suggestions as NonNullable<Rig["suggestions"]>;
    const learnedTexts: string[] = [];
    const original = service.learn.bind(service);
    service.learn = (text) => {
      learnedTexts.push(text);
      original(text);
    };
    keyIdeal(rig, "Na");
    rig.press(LONG_HOLD_MS);
    scanTo(rig, "Delete", TAP_MS);
    rig.press(HOLD_MS);
    expect(learnedTexts).toEqual([]);
    keyLetterCode(rig, COMMAND_CODE.speak, IDEAL_RHYTHM);
    expect(rig.speaker.spoken).toEqual(["N"]);
    expect(learnedTexts).toEqual(["N"]);
    expect(rig.vocabulary?.getView().learned.get("n")).toBe(1);
  });

  it("after an accept, announces the next-word suggestions with the choice", async () => {
    const rig = await readyRig();
    rig.vocabulary?.learnFromSpoken("Need nurse");
    keyIdeal(rig, "N");
    rig.press(LONG_HOLD_MS);
    expect(menuLabels(rig)[0]).toBe("Need");
    rig.press(HOLD_MS);
    const snapshot = rig.controller.getSnapshot();
    expect(snapshot.composer.message).toBe("Need ");
    expect(snapshot.suggestions.map((s) => s.label)).toEqual(["nurse"]);
    expect(snapshot.announcement.text).toBe("Need. Menu closed. Suggestions: nurse");
  });

  it("keys WTR, lets the word pause add the space, and accepts Water in place of wtr", async () => {
    const rig = await readyRig();
    keyIdeal(rig, "Wtr");
    rig.settle(WORD_PAUSE_MS);
    expect(rig.controller.getSnapshot().composer.message).toBe("Wtr ");
    expect(rig.controller.getSnapshot().suggestions[0]).toMatchObject({
      label: "wtr \u2192 Water",
      replaces: "finished-word",
    });
    rig.press(LONG_HOLD_MS);
    expect(menuLabels(rig)[rig.controller.getSnapshot().menu.index]).toBe("wtr \u2192 Water");
    rig.press(HOLD_MS);
    const snapshot = rig.controller.getSnapshot();
    expect(snapshot.composer.message).toBe("Water ");
    expect(snapshot.menu.open).toBe(false);
    expect(rig.sound.calls.at(-1)).toBe("itemChosen");
  });

  it("a stale finished-word accept leaves the message alone and says so", async () => {
    const rig = await readyRig();
    keyIdeal(rig, "Wtr");
    rig.settle(WORD_PAUSE_MS);
    rig.press(LONG_HOLD_MS);
    expect(menuLabels(rig)[0]).toBe("wtr \u2192 Water");
    // The menu items are frozen. Redefining the shorthand under the open menu makes the frozen
    // "water" no longer fit "Wtr ".
    expect(rig.vocabulary?.addShorthand("wtr", "wait")).toEqual({ ok: true });
    rig.press(HOLD_MS);
    const snapshot = rig.controller.getSnapshot();
    expect(snapshot.composer.message).toBe("Wtr ");
    expect(snapshot.menu.open).toBe(false);
    expect(snapshot.announcement.text).toBe("That suggestion no longer fits. Menu closed.");
  });

  it("the stale check compares replaces: a finished-word accept on a message with no finished word is stale", async () => {
    // A registry item standing in for a finished-word suggestion frozen on "Wtr " when the
    // message is now "Wtr": kind and text match the current expansion, `replaces` does not.
    const staleItem: MenuItem = {
      id: "stale-finished",
      label: "Stale finished water",
      order: 5,
      action: (c) =>
        c.acceptSuggestion({ kind: "expansion", text: "water", replaces: "finished-word" }),
    };
    const rig = await readyRig({ menuRegistry: [...coreMenuItems, staleItem] });
    keyIdeal(rig, "Wtr");
    expect(rig.controller.getSnapshot().composer.message).toBe("Wtr");
    rig.press(LONG_HOLD_MS);
    scanTo(rig, "Stale finished water", TAP_MS);
    rig.press(HOLD_MS);
    const snapshot = rig.controller.getSnapshot();
    expect(snapshot.composer.message).toBe("Wtr");
    expect(snapshot.menu.open).toBe(false);
    expect(snapshot.announcement.text).toBe("That suggestion no longer fits. Menu closed.");
  });

  it("keys normally while the word list is still loading", () => {
    const rig = createRig({ suggestions: { loadWordList: () => new Promise<string>(() => {}) } });
    keyIdeal(rig, "E");
    const snapshot = rig.controller.getSnapshot();
    expect(snapshot.composer.message).toBe("E");
    expect(snapshot.wordListStatus).toBe("loading");
  });

  it("without a suggestion service shows no suggestions and announces only the letter", () => {
    const rig = createRig();
    keyIdeal(rig, "W");
    const snapshot = rig.controller.getSnapshot();
    expect(snapshot.suggestions).toEqual([]);
    expect(snapshot.wordListStatus).toBe("off");
    expect(snapshot.announcement.text).toBe("Letter W");
  });
});

describe("compose controller: Clear learned words", () => {
  it("asks first, with Cancel highlighted", async () => {
    const { rig } = await clearLearnedConfirmation();
    expect(menuLabels(rig)).toEqual(["Cancel", "Clear learned words"]);
    expect(rig.controller.getSnapshot().menu.index).toBe(0);
  });

  it("Cancel keeps the learned words and returns to the item", async () => {
    const { rig, learned } = await clearLearnedConfirmation();
    rig.press(HOLD_MS); // Cancel
    expect(rig.controller.getSnapshot().menu.confirming).toBe(false);
    expect(menuLabels(rig)[rig.controller.getSnapshot().menu.index]).toBe("Clear learned words");
    expect(learned()).toBe(2);
  });

  it("a long hold leaves the confirmation and keeps the learned words", async () => {
    const { rig, learned } = await clearLearnedConfirmation();
    rig.press(LONG_HOLD_MS);
    expect(rig.controller.getSnapshot().menu.open).toBe(true);
    expect(rig.controller.getSnapshot().menu.confirming).toBe(false);
    expect(learned()).toBe(2);
  });

  it("confirming clears them, closes the menu and says so", async () => {
    const { rig, learned } = await clearLearnedConfirmation();
    rig.press(TAP_MS);
    rig.press(HOLD_MS); // confirm
    const snapshot = rig.controller.getSnapshot();
    expect(learned()).toBe(0);
    expect(snapshot.menu.open).toBe(false);
    expect(snapshot.notice).toBe("learned-cleared");
    expect(snapshot.announcement.text).toBe("Learned words cleared. Menu closed.");
  });

  it("the cleared notice stays, however long the operator waits, until the next press", async () => {
    const { rig } = await clearLearnedConfirmation();
    rig.press(TAP_MS);
    rig.press(HOLD_MS); // confirm
    rig.settle(5000);
    expect(rig.controller.getSnapshot().notice).toBe("learned-cleared");
    rig.press(TAP_MS);
    expect(rig.controller.getSnapshot().notice).toBeNull();
  });
});
