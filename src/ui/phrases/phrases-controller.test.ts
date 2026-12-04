import { describe, expect, it } from "vitest";
import { DEFAULT_PHRASES } from "../../data";
import { createTestVocabularyStore } from "../shared/test-helpers";
import { createPhrasesRig } from "./test-helpers";

describe("phrases controller: feedback and frames", () => {
  it("gives the sidetone, the sounder click and an emit in the same call as the down", () => {
    const rig = createPhrasesRig();
    let emits = 0;
    rig.controller.subscribe(() => emits++);
    rig.sound.calls.length = 0;
    rig.hub.emit({ type: "down", switchId: "primary", source: "keyboard", timestamp: 1000 });
    expect(rig.sound.calls).toEqual(["ensureRunning", "startSidetone", "sounderDown"]);
    expect(emits).toBeGreaterThanOrEqual(1);
    expect(rig.controller.getSnapshot().pressStartedAt).toBe(1000);

    rig.sound.calls.length = 0;
    emits = 0;
    rig.hub.emit({
      type: "up",
      switchId: "primary",
      source: "keyboard",
      timestamp: 1000 + rig.ms.tap,
    });
    expect(rig.sound.calls.slice(0, 2)).toEqual(["stopSidetone", "sounderUp"]);
    expect(emits).toBeGreaterThanOrEqual(1);
    expect(rig.controller.getSnapshot().pressStartedAt).toBeNull();
  });

  it("requests no frame while idle and one frame at a time only while the switch is down", () => {
    const rig = createPhrasesRig();
    expect(rig.scheduler.requested).toBe(0);
    rig.tap();
    rig.hold();
    expect(rig.scheduler.pending).toBe(0);

    rig.hub.emit({
      type: "down",
      switchId: "primary",
      source: "keyboard",
      timestamp: rig.clock.now(),
    });
    expect(rig.scheduler.pending).toBe(1);
    rig.clock.set(rig.clock.now() + 100);
    rig.scheduler.runFrame();
    expect(rig.scheduler.pending).toBe(1);
    expect(rig.controller.getSnapshot().now).toBe(rig.clock.now());
    rig.hub.emit({
      type: "up",
      switchId: "primary",
      source: "keyboard",
      timestamp: rig.clock.now(),
    });
    expect(rig.scheduler.pending).toBe(0);
    // Nothing moves on its own while time passes.
    const before = rig.controller.getSnapshot().view;
    rig.clock.set(rig.clock.now() + 60_000);
    rig.scheduler.runFrame();
    expect(rig.controller.getSnapshot().view).toEqual(before);
  });

  it("ignores an up with no matching down", () => {
    const rig = createPhrasesRig();
    const before = rig.controller.getSnapshot();
    rig.sound.calls.length = 0;
    rig.hub.emit({ type: "up", switchId: "primary", source: "keyboard", timestamp: 2000 });
    expect(rig.sound.calls).toEqual([]);
    expect(rig.controller.getSnapshot()).toBe(before);
  });

  it("ignores a press shorter than the minimum press", () => {
    const rig = createPhrasesRig();
    const bounceMs = 5;
    rig.press(bounceMs);
    expect(rig.highlighted()).toBe("Yes");
    expect(rig.speaker.spoken).toEqual([]);
  });
});

describe("phrases controller: speaking", () => {
  it("tap, tap, hold speaks Thank you, logs it with the wall-clock time and stays on it", () => {
    const rig = createPhrasesRig();
    const vocabulary = createTestVocabularyStore();
    const vocabularyBefore = vocabulary.getView();
    rig.wallClock.set(Date.UTC(2026, 11, 3, 10, 5));
    rig.tap();
    rig.tap();
    expect(rig.highlighted()).toBe("Thank you");
    rig.sound.calls.length = 0;
    rig.hold();
    expect(rig.speaker.spoken).toEqual(["Thank you"]);
    expect(rig.sound.calls).toContain("itemChosen");
    const { log, message } = rig.session.getComposer();
    expect(message).toBe("");
    expect(log).toHaveLength(1);
    expect(log[0]?.text).toBe("Thank you");
    expect(log[0]?.spokenAt).toBe(Date.UTC(2026, 11, 3, 10, 5));
    const snap = rig.controller.getSnapshot();
    expect(snap.lastSaid).toBe("Thank you");
    expect(snap.announcement.text).toBe("Spoken: Thank you");
    expect(snap.view).toEqual({ kind: "list", index: 2 });
    // The controller has no vocabulary: nothing is taught.
    expect(vocabulary.getView()).toBe(vocabularyBefore);
    expect(Object.keys(rig.deps)).not.toContain("vocabulary");
  });

  it("keeps the Message when a phrase is spoken", () => {
    const rig = createPhrasesRig({ message: "I want " });
    rig.hold();
    expect(rig.speaker.spoken).toEqual(["Yes"]);
    expect(rig.session.getComposer().message).toBe("I want ");
  });

  it("with speech unavailable still logs the phrase and shows it as last said", () => {
    const rig = createPhrasesRig({ speechAvailable: false });
    expect(rig.controller.getSnapshot().speechUnavailable).toBe(true);
    rig.tap();
    rig.hold();
    expect(rig.session.getComposer().log.map((e) => e.text)).toEqual(["No"]);
    expect(rig.controller.getSnapshot().lastSaid).toBe("No");
  });

  it("leaves the adaptive state unchanged after many presses", () => {
    const rig = createPhrasesRig();
    const before = rig.session.timing("keyboard");
    for (let i = 0; i < 30; i++) {
      rig.tap();
      if (i % 3 === 0) rig.hold();
    }
    expect(rig.session.timing("keyboard")).toBe(before);
    expect(rig.session.timing("keyboard").adaptive).toBe(before.adaptive);
  });
});

describe("phrases controller: cues, store and leaving", () => {
  it("leaves Add current message out when there is nothing to add, and says why", () => {
    const rig = createPhrasesRig();
    for (let i = 0; i < DEFAULT_PHRASES.length; i++) rig.tap();
    // The first item after the phrases is Edit phrases, and it can be chosen.
    expect(rig.highlighted()).toBe("Edit phrases");
    expect(rig.labels()).not.toContain("Add current message");
    expect(rig.controller.getSnapshot().unavailable).toEqual([
      "Add current message is not available. Nothing to add. Write a message in Compose first.",
    ]);
    rig.sound.calls.length = 0;
    rig.hold();
    expect(rig.sound.calls).toContain("itemChosen");
    expect(rig.sound.calls).not.toContain("rejected");
    expect(rig.controller.getSnapshot().title).toBe("Edit phrases");
  });

  it("adds the current message to the store, highlights it and keeps the Message", () => {
    const rig = createPhrasesRig({ message: "Hi " });
    for (let i = 0; i < DEFAULT_PHRASES.length; i++) rig.tap();
    rig.sound.calls.length = 0;
    rig.hold();
    expect(rig.sound.calls).toContain("itemChosen");
    expect(rig.phrases.getPhrases()).toEqual([...DEFAULT_PHRASES, "Hi"]);
    expect(rig.highlighted()).toBe("Hi");
    expect(rig.controller.getSnapshot().announcement.text).toBe("Added. Hi");
    expect(rig.session.getComposer().message).toBe("Hi ");
  });

  it("moves up, deletes with confirmation and restores defaults through the store", () => {
    const rig = createPhrasesRig();
    // Edit phrases.
    for (let i = 0; i < DEFAULT_PHRASES.length; i++) rig.tap();
    rig.hold();
    expect(rig.controller.getSnapshot().title).toBe("Edit phrases");
    // Choose "No", Move up.
    rig.tap();
    rig.hold();
    expect(rig.controller.getSnapshot().title).toBe("No");
    rig.hold();
    expect(rig.phrases.getPhrases().slice(0, 2)).toEqual(["No", "Yes"]);
    expect(rig.controller.getSnapshot().announcement.text).toBe("Moved up. 1 of 9");
    // "No" is first now, so Move up is left out and Delete is highlighted: it asks first.
    expect(rig.labels()).toEqual(["Delete", "Back"]);
    rig.hold();
    expect(rig.labels()).toEqual(["Cancel", "Delete"]);
    expect(rig.highlighted()).toBe("Cancel");
    rig.tap();
    rig.hold();
    expect(rig.phrases.getPhrases()).toEqual(DEFAULT_PHRASES.filter((p) => p !== "No"));
    expect(rig.controller.getSnapshot().view).toEqual({ kind: "edit", index: 0 });
    expect(rig.controller.getSnapshot().announcement.text).toBe("Deleted. No");
    // Restore defaults with its confirmation.
    for (let i = 0; i < DEFAULT_PHRASES.length - 1; i++) rig.tap();
    expect(rig.highlighted()).toBe("Restore defaults");
    rig.hold();
    rig.tap();
    rig.hold();
    expect(rig.phrases.getPhrases()).toEqual(DEFAULT_PHRASES);
    expect(rig.controller.getSnapshot().announcement.text).toBe("Default phrases restored");
  });

  it("fires onLeave on a long hold in the list view, and on Back", () => {
    const rig = createPhrasesRig();
    let left = 0;
    const off = rig.controller.onLeave(() => left++);
    rig.longHold();
    expect(left).toBe(1);
    for (let i = 0; i < DEFAULT_PHRASES.length + 1; i++) rig.tap();
    expect(rig.highlighted()).toBe("Back");
    rig.hold();
    expect(left).toBe(2);
    off();
    rig.longHold();
    expect(left).toBe(2);
  });

  it("goes back one level on a long hold inside the edit views without leaving", () => {
    const rig = createPhrasesRig();
    let left = 0;
    rig.controller.onLeave(() => left++);
    for (let i = 0; i < DEFAULT_PHRASES.length; i++) rig.tap();
    rig.hold();
    rig.hold();
    expect(rig.controller.getSnapshot().view.kind).toBe("actions");
    rig.longHold();
    expect(rig.controller.getSnapshot().view).toEqual({ kind: "edit", index: 0 });
    rig.longHold();
    expect(rig.highlighted()).toBe("Edit phrases");
    expect(left).toBe(0);
  });

  it("reads tap and hold from the dot and dash switches in two-switch mode", () => {
    const rig = createPhrasesRig();
    rig.settings.setKeyingMode("two-switch");
    rig.press(rig.ms.hold, { switchId: "dot" });
    expect(rig.highlighted()).toBe("No");
    rig.press(rig.ms.tap, { switchId: "dash" });
    expect(rig.speaker.spoken).toEqual(["No"]);
  });

  it("applies the sound mode and voice from settings", () => {
    const rig = createPhrasesRig();
    expect(rig.sound.calls).toContain("mode:tone");
    rig.settings.setSoundMode("off");
    expect(rig.sound.calls).toContain("mode:off");
  });
});

describe("phrases controller: interrupt", () => {
  it("drops the press without classifying it and keeps the view", () => {
    const rig = createPhrasesRig();
    rig.tap();
    expect(rig.highlighted()).toBe("No");
    const downAt = rig.clock.now();
    rig.hub.emit({ type: "down", switchId: "primary", source: "keyboard", timestamp: downAt });
    expect(rig.scheduler.pending).toBe(1);
    rig.sound.calls.length = 0;
    rig.hub.interrupt();
    expect(rig.sound.calls).toEqual(["stopSidetone"]);
    expect(rig.scheduler.pending).toBe(0);
    expect(rig.controller.getSnapshot().pressStartedAt).toBeNull();
    // The release of the dropped press is ignored.
    rig.hub.emit({
      type: "up",
      switchId: "primary",
      source: "keyboard",
      timestamp: downAt + rig.ms.hold,
    });
    expect(rig.speaker.spoken).toEqual([]);
    expect(rig.highlighted()).toBe("No");
  });

  it("stops listening for interrupts and switch events after stop", () => {
    const rig = createPhrasesRig();
    rig.controller.stop();
    rig.hub.emit({ type: "down", switchId: "primary", source: "keyboard", timestamp: 1000 });
    expect(rig.controller.getSnapshot().pressStartedAt).toBeNull();
    expect(rig.hub.stopCount).toBe(1);
  });
});
