import { describe, expect, it } from "vitest";
import {
  alarmMenuItems,
  coreMenuItems,
  phrasesMenuItems,
  updateMenuItems,
  vocabularyMenuItems,
} from "./menu-registry";
import {
  COMMAND_CODE,
  HOLD_MS,
  LONG_HOLD_MS,
  TAP_MS,
  createRig,
  highlightedLabel,
  keyLetterCode,
  keyText,
  menuLabels,
  scanTo,
} from "./test-helpers";

/** Shorter than the minimum press, as a bounce or a tremor would be. */
const BOUNCE_MS = 5;

const FULL_REGISTRY = [
  ...coreMenuItems,
  ...vocabularyMenuItems,
  ...phrasesMenuItems,
  ...alarmMenuItems,
];

describe("compose controller: the action menu", () => {
  it("opens the menu on a long hold and does not key the hold", () => {
    const rig = createRig();
    rig.press(LONG_HOLD_MS);
    const menu = rig.controller.getSnapshot().menu;
    expect(menu.open).toBe(true);
    expect(menu.items.map((i) => i.label)).toEqual([
      "Space",
      "Delete",
      "Speak",
      "Clear message",
      "Close",
    ]);
    expect(menu.index).toBe(0);
    expect(rig.sound.calls).toContain("menuOpened");
    expect(rig.controller.getSnapshot().sequence).toEqual([]);
  });

  it("scans with a tap, wraps, and closes with a long hold", () => {
    const rig = createRig();
    rig.press(LONG_HOLD_MS);
    rig.press(TAP_MS);
    expect(rig.controller.getSnapshot().menu.index).toBe(1);
    for (let i = 0; i < 4; i++) rig.press(TAP_MS);
    expect(rig.controller.getSnapshot().menu.index).toBe(0);
    rig.press(LONG_HOLD_MS);
    expect(rig.controller.getSnapshot().menu.open).toBe(false);
  });

  it("ignores presses shorter than the minimum press in the menu", () => {
    const rig = createRig();
    rig.press(LONG_HOLD_MS);
    rig.press(BOUNCE_MS);
    expect(rig.controller.getSnapshot().menu.index).toBe(0);
    expect(rig.controller.getSnapshot().menu.open).toBe(true);
  });

  it("Speak sends the message to the speaker and the log", () => {
    const rig = createRig();
    keyText(rig, "Hi");
    rig.press(LONG_HOLD_MS);
    rig.press(TAP_MS);
    rig.press(TAP_MS); // Speak
    rig.press(HOLD_MS); // choose
    const snap = rig.controller.getSnapshot();
    expect(rig.speaker.spoken).toEqual(["Hi"]);
    expect(snap.composer.log.map((l) => l.text)).toEqual(["Hi"]);
    expect(snap.composer.log[0]?.spokenAt).toBe(rig.wallClock.now());
    expect(snap.composer.message).toBe("");
    expect(snap.menu.open).toBe(false);
    expect(snap.announcement.text).toBe("Spoken: Hi");
    expect(rig.sound.calls).toContain("itemChosen");
  });

  it("reports nothing to say until the next press", () => {
    const rig = createRig();
    rig.press(LONG_HOLD_MS);
    rig.press(TAP_MS);
    rig.press(TAP_MS);
    rig.press(HOLD_MS);
    expect(rig.controller.getSnapshot().nothingToSay).toBe(true);
    expect(rig.speaker.spoken).toEqual([]);
    rig.press(TAP_MS);
    expect(rig.controller.getSnapshot().nothingToSay).toBe(false);
  });

  it("Clear message asks first; long hold cancels, Clear clears", () => {
    const rig = createRig();
    keyText(rig, "A");
    rig.press(LONG_HOLD_MS);
    for (let i = 0; i < 3; i++) rig.press(TAP_MS);
    rig.press(HOLD_MS); // choose Clear message
    let menu = rig.controller.getSnapshot().menu;
    expect(menu.confirming).toBe(true);
    expect(menu.items.map((i) => i.label)).toEqual(["Cancel", "Clear message"]);
    expect(menu.index).toBe(0);
    rig.press(LONG_HOLD_MS); // cancel by long hold
    menu = rig.controller.getSnapshot().menu;
    expect(menu.open).toBe(true);
    expect(menu.confirming).toBe(false);
    expect(rig.controller.getSnapshot().composer.message).toBe("A");
    rig.press(HOLD_MS); // Clear message again
    rig.press(HOLD_MS); // choose Cancel
    expect(rig.controller.getSnapshot().menu.confirming).toBe(false);
    rig.press(HOLD_MS);
    rig.press(TAP_MS);
    rig.press(HOLD_MS); // Clear
    expect(rig.controller.getSnapshot().composer.message).toBe("");
    expect(rig.controller.getSnapshot().menu.open).toBe(false);
  });
});

describe("compose controller: Phrases and Alarm in the menu", () => {
  it("with no suggestions lists Space, Delete, Speak, Phrases, Clear message, Clear learned words, Alarm, Close", () => {
    const rig = createRig({ menuRegistry: FULL_REGISTRY });
    rig.press(LONG_HOLD_MS);
    expect(menuLabels(rig)).toEqual([
      "Space",
      "Delete",
      "Speak",
      "Phrases",
      "Clear message",
      "Clear learned words",
      "Alarm",
      "Close",
    ]);
    expect(rig.controller.getSnapshot().menu.items.find((i) => i.id === "alarm")?.commandHint).toBe(
      "cmd:alarm",
    );
  });

  it('choosing Phrases plays item chosen, closes the menu, then fires onNavigate("phrases") once', () => {
    const rig = createRig({ menuRegistry: FULL_REGISTRY });
    keyText(rig, "H");
    const seen: { target: string; menuOpen: boolean; cueBefore: boolean }[] = [];
    rig.controller.onNavigate((target) => {
      seen.push({
        target,
        menuOpen: rig.controller.getSnapshot().menu.open,
        cueBefore: rig.sound.calls.includes("itemChosen"),
      });
    });
    rig.press(LONG_HOLD_MS);
    scanTo(rig, "Phrases");
    rig.sound.calls.length = 0;
    rig.press(HOLD_MS);
    expect(seen).toEqual([{ target: "phrases", menuOpen: false, cueBefore: true }]);
    const snapshot = rig.controller.getSnapshot();
    expect(snapshot.menu.open).toBe(false);
    expect(snapshot.announcement.text).toBe("Phrases. Menu closed.");
    // The Message is untouched and nothing was spoken.
    expect(snapshot.composer.message).toBe("H");
    expect(rig.speaker.spoken).toEqual([]);
    // A later choice of another item does not navigate again.
    rig.press(LONG_HOLD_MS);
    rig.press(HOLD_MS); // Space
    expect(seen).toHaveLength(1);
  });

  it("an unsubscribed navigation listener is not called", () => {
    const rig = createRig({ menuRegistry: FULL_REGISTRY });
    let count = 0;
    const off = rig.controller.onNavigate(() => count++);
    off();
    rig.press(LONG_HOLD_MS);
    scanTo(rig, "Phrases");
    rig.press(HOLD_MS);
    expect(count).toBe(0);
    expect(rig.controller.getSnapshot().menu.open).toBe(false);
  });

  it("choosing Alarm closes the menu and fires the alarm listeners once, without navigating", () => {
    const rig = createRig({ menuRegistry: FULL_REGISTRY });
    keyText(rig, "H");
    let alarms = 0;
    let navigations = 0;
    rig.controller.onAlarm(() => alarms++);
    rig.controller.onNavigate(() => navigations++);
    rig.press(LONG_HOLD_MS);
    scanTo(rig, "Alarm");
    rig.press(HOLD_MS);
    const snapshot = rig.controller.getSnapshot();
    expect(alarms).toBe(1);
    expect(navigations).toBe(0);
    expect(snapshot.menu.open).toBe(false);
    expect(snapshot.composer.message).toBe("H");
    expect(rig.sound.calls).toContain("itemChosen");
  });

  it("keyed SOS fires the alarm and leaves the Message unchanged and the vocabulary untaught", () => {
    const rig = createRig({ menuRegistry: FULL_REGISTRY, suggestions: true });
    const service = rig.suggestions as NonNullable<typeof rig.suggestions>;
    const learned: string[] = [];
    const original = service.learn.bind(service);
    service.learn = (text) => {
      learned.push(text);
      original(text);
    };
    let alarms = 0;
    rig.controller.onAlarm(() => alarms++);
    keyText(rig, "Hi");
    expect(rig.controller.getSnapshot().composer.message).toBe("Hi");
    keyLetterCode(rig, COMMAND_CODE.alarm);
    const snapshot = rig.controller.getSnapshot();
    expect(alarms).toBe(1);
    expect(snapshot.composer.message).toBe("Hi");
    expect(snapshot.composer.log).toEqual([]);
    expect(rig.speaker.spoken).toEqual([]);
    expect(learned).toEqual([]);
    expect(rig.vocabulary?.getView().learned.size).toBe(0);
  });
});

describe("compose controller: the Update item", () => {
  function updateRig() {
    let waiting = false;
    let reads = 0;
    let applied = 0;
    const rig = createRig({
      menuRegistry: FULL_REGISTRY,
      dynamicMenuItems: () => {
        reads++;
        return waiting ? updateMenuItems(() => applied++) : [];
      },
    });
    return {
      rig,
      setWaiting: (value: boolean) => (waiting = value),
      reads: () => reads,
      applied: () => applied,
    };
  }

  it("reads dynamicMenuItems at each menu open and not while the menu is open", () => {
    const { rig, setWaiting, reads } = updateRig();
    rig.press(LONG_HOLD_MS);
    expect(reads()).toBe(1);
    expect(menuLabels(rig)).not.toContain("Update ready");
    setWaiting(true);
    rig.press(TAP_MS);
    rig.press(TAP_MS);
    expect(reads()).toBe(1);
    expect(menuLabels(rig)).not.toContain("Update ready");
    expect(rig.controller.getSnapshot().menu.index).toBe(2);
    rig.press(LONG_HOLD_MS); // close
    rig.press(LONG_HOLD_MS); // open again
    expect(reads()).toBe(2);
    expect(menuLabels(rig)).toEqual([
      "Space",
      "Delete",
      "Speak",
      "Phrases",
      "Clear message",
      "Clear learned words",
      "Alarm",
      "Update ready",
      "Close",
    ]);
  });

  it("confirms with Cancel first; Cancel and a long hold keep the item and the Message", () => {
    const { rig, setWaiting, applied } = updateRig();
    setWaiting(true);
    keyText(rig, "Hi");
    rig.press(LONG_HOLD_MS);
    scanTo(rig, "Update ready");
    rig.press(HOLD_MS);
    expect(rig.controller.getSnapshot().menu.confirming).toBe(true);
    expect(menuLabels(rig)).toEqual(["Cancel", "Update now"]);
    expect(rig.controller.getSnapshot().menu.index).toBe(0);

    rig.press(HOLD_MS); // Cancel
    expect(rig.controller.getSnapshot().menu.confirming).toBe(false);
    expect(highlightedLabel(rig)).toBe("Update ready");
    expect(menuLabels(rig)).toContain("Update ready");

    rig.press(HOLD_MS);
    rig.press(LONG_HOLD_MS); // a long hold leaves the confirmation
    expect(rig.controller.getSnapshot().menu.open).toBe(true);
    expect(rig.controller.getSnapshot().menu.confirming).toBe(false);
    expect(menuLabels(rig)).toContain("Update ready");
    expect(rig.controller.getSnapshot().composer.message).toBe("Hi");
    expect(applied()).toBe(0);
  });

  it("Update now calls the action once", () => {
    const { rig, setWaiting, applied } = updateRig();
    setWaiting(true);
    rig.press(LONG_HOLD_MS);
    scanTo(rig, "Update ready");
    rig.press(HOLD_MS);
    rig.press(TAP_MS); // to "Update now"
    expect(highlightedLabel(rig)).toBe("Update now");
    rig.press(HOLD_MS);
    expect(applied()).toBe(1);
    expect(rig.controller.getSnapshot().menu.open).toBe(false);
  });

  it("without dynamicMenuItems the menu is unchanged", () => {
    const rig = createRig({ menuRegistry: FULL_REGISTRY });
    rig.press(LONG_HOLD_MS);
    expect(menuLabels(rig)).toEqual([
      "Space",
      "Delete",
      "Speak",
      "Phrases",
      "Clear message",
      "Clear learned words",
      "Alarm",
      "Close",
    ]);
  });
});
