import { describe, expect, it } from "vitest";
import { defaultTimingConfig } from "../../engine";
import { createRig } from "./test-helpers";
import type { Rig } from "./test-helpers";

const DOT = 100;
const DASH = 600; // above the 2-unit (480 ms) threshold, below the 7-unit (1680 ms) long hold
const LONG = 2000;
const LETTER_PAUSE = 4 * defaultTimingConfig("keyboard").unitMs + 50;

function key(rig: Rig, pattern: string): void {
  for (const ch of pattern) {
    rig.press(ch === "." ? DOT : DASH);
    rig.settle(100);
  }
}

function letter(rig: Rig, pattern: string): void {
  key(rig, pattern);
  rig.settle(LETTER_PAUSE);
}

describe("compose controller", () => {
  it("keys a letter into the message", () => {
    const rig = createRig();
    letter(rig, "...."); // H
    letter(rig, ".."); // I
    expect(rig.controller.getSnapshot().composer.message).toBe("Hi");
    expect(rig.controller.getSnapshot().announcement.text).toBe("Letter I");
  });

  it("starts and stops the hub with its own lifecycle", () => {
    const rig = createRig();
    expect(rig.hub.started).toBe(true);
    rig.controller.stop();
    expect(rig.hub.started).toBe(false);
    expect(rig.hub.stopCount).toBe(1);
  });

  it("requests no frame while idle, and at most one while pending", () => {
    const rig = createRig();
    expect(rig.scheduler.requested).toBe(0);
    rig.press(DOT);
    expect(rig.scheduler.pending).toBe(1);
    rig.settle(LETTER_PAUSE); // commits E, space armed, then word pause
    rig.settle(10_000);
    expect(rig.scheduler.pending).toBe(0);
    const requested = rig.scheduler.requested;
    rig.settle(1000);
    expect(rig.scheduler.requested).toBe(requested);
  });

  it("keeps ticking while a word space is armed, then goes idle", () => {
    const rig = createRig();
    letter(rig, "."); // E
    expect(rig.scheduler.pending).toBe(1);
    rig.settle(9 * 240 + 100);
    expect(rig.scheduler.pending).toBe(0);
    expect(rig.controller.getSnapshot().composer.message).toBe("E ");
  });

  it("opens the menu on a long hold and does not key the hold", () => {
    const rig = createRig();
    rig.press(LONG);
    const menu = rig.controller.getSnapshot().menu;
    expect(menu.open).toBe(true);
    expect(menu.items.map((i) => i.label)).toEqual(["Space", "Delete", "Speak", "Clear message", "Close"]);
    expect(menu.index).toBe(0);
    expect(rig.sound.calls).toContain("menuOpened");
    expect(rig.controller.getSnapshot().sequence).toEqual([]);
  });

  it("scans with a tap, wraps, and closes with a long hold", () => {
    const rig = createRig();
    rig.press(LONG);
    rig.press(DOT);
    expect(rig.controller.getSnapshot().menu.index).toBe(1);
    for (let i = 0; i < 4; i++) rig.press(DOT);
    expect(rig.controller.getSnapshot().menu.index).toBe(0);
    rig.press(LONG);
    expect(rig.controller.getSnapshot().menu.open).toBe(false);
  });

  it("ignores presses shorter than the minimum press in the menu", () => {
    const rig = createRig();
    rig.press(LONG);
    rig.press(5);
    expect(rig.controller.getSnapshot().menu.index).toBe(0);
    expect(rig.controller.getSnapshot().menu.open).toBe(true);
  });

  it("Speak sends the message to the speaker and the log", () => {
    const rig = createRig();
    letter(rig, "...."); // H
    letter(rig, ".."); // I
    rig.press(LONG);
    rig.press(DOT);
    rig.press(DOT); // Speak
    rig.press(DASH); // choose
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
    rig.press(LONG);
    rig.press(DOT);
    rig.press(DOT);
    rig.press(DASH);
    expect(rig.controller.getSnapshot().nothingToSay).toBe(true);
    expect(rig.speaker.spoken).toEqual([]);
    rig.press(DOT);
    expect(rig.controller.getSnapshot().nothingToSay).toBe(false);
  });

  it("Clear message asks first; long hold cancels, Clear clears", () => {
    const rig = createRig();
    letter(rig, ".-"); // A
    rig.press(LONG);
    for (let i = 0; i < 3; i++) rig.press(DOT);
    rig.press(DASH); // choose Clear message
    let menu = rig.controller.getSnapshot().menu;
    expect(menu.confirming).toBe(true);
    expect(menu.items.map((i) => i.label)).toEqual(["Cancel", "Clear message"]);
    expect(menu.index).toBe(0);
    rig.press(LONG); // cancel by long hold
    menu = rig.controller.getSnapshot().menu;
    expect(menu.open).toBe(true);
    expect(menu.confirming).toBe(false);
    expect(rig.controller.getSnapshot().composer.message).toBe("A");
    rig.press(DASH); // Clear message again
    rig.press(DASH); // choose Cancel
    expect(rig.controller.getSnapshot().menu.confirming).toBe(false);
    rig.press(DASH);
    rig.press(DOT);
    rig.press(DASH); // Clear
    expect(rig.controller.getSnapshot().composer.message).toBe("");
    expect(rig.controller.getSnapshot().menu.open).toBe(false);
  });

  it("deletes with the keyed command code", () => {
    const rig = createRig();
    letter(rig, ".-"); // A
    letter(rig, ".-.-"); // delete
    expect(rig.controller.getSnapshot().composer.message).toBe("");
  });

  it("re-exposes the alarm request", () => {
    const rig = createRig();
    let count = 0;
    rig.controller.onAlarm(() => count++);
    letter(rig, "...---...");
    expect(count).toBe(1);
  });

  it("rejects an unknown sequence with a cue and a tape entry", () => {
    const rig = createRig();
    letter(rig, "......."); // seven dots matches nothing
    const snap = rig.controller.getSnapshot();
    expect(snap.composer.tape.some((e) => e.kind === "rejected")).toBe(true);
    expect(rig.sound.calls).toContain("rejected");
    expect(snap.composer.message).toBe("");
  });

  it("gives immediate sound feedback on down and up", () => {
    const rig = createRig();
    rig.press(DOT);
    expect(rig.sound.calls.filter((c) => !c.startsWith("mode:")).slice(0, 5)).toEqual(["ensureRunning", "startSidetone", "sounderDown", "stopSidetone", "sounderUp"]);
  });

  it("ignores an up it never saw a down for (the press that left Welcome)", () => {
    const rig = createRig();
    rig.hub.emit({ type: "up", switchId: "primary", source: "keyboard", timestamp: 1010 });
    expect(rig.sound.calls.filter((c) => !c.startsWith("mode:"))).toEqual([]);
    expect(rig.controller.getSnapshot().composer.tape).toEqual([]);
    expect(rig.scheduler.requested).toBe(0);
  });

  it("keeps adaptive state per source", () => {
    const rig = createRig();
    for (let i = 0; i < 6; i++) {
      rig.press(80, { source: "pointer" });
      rig.press(300, { source: "pointer" });
      rig.settle(2000);
    }
    const pointerTiming = rig.controller.getSnapshot().timing;
    rig.press(DOT, { source: "keyboard" });
    expect(rig.controller.getSnapshot().activeSource).toBe("keyboard");
    expect(rig.controller.getSnapshot().timing.unitMs).toBe(240);
    expect(pointerTiming.unitMs).not.toBe(240);
  });

  it("uses the dot and dash switches in two-switch mode, including in the menu", () => {
    const rig = createRig();
    rig.settings.setKeyingMode("two-switch");
    expect(rig.hub.modes).toContain("two-switch");
    rig.press(DOT, { switchId: "dot" });
    rig.settle(100);
    rig.press(DOT, { switchId: "dash" }); // a short press on the dash switch is still a dash
    rig.settle(100);
    expect(rig.controller.getSnapshot().sequence).toEqual(["dot", "dash"]);
    rig.settle(LETTER_PAUSE);
    expect(rig.controller.getSnapshot().composer.message).toBe("A");
    rig.press(LONG, { switchId: "dot" });
    expect(rig.controller.getSnapshot().menu.open).toBe(true);
    rig.press(DOT, { switchId: "dot" });
    expect(rig.controller.getSnapshot().menu.index).toBe(1);
    rig.press(DOT, { switchId: "dash" }); // dash switch chooses, however briefly
    expect(rig.controller.getSnapshot().composer.message).toBe("");
  });

  it("flags unavailable speech", () => {
    const rig = createRig({ speechAvailable: false });
    expect(rig.controller.getSnapshot().speechUnavailable).toBe(true);
  });

  it("shows the hold start while the switch is down and the letter pause start while waiting", () => {
    const rig = createRig();
    rig.hub.emit({ type: "down", switchId: "primary", source: "keyboard", timestamp: 1000 });
    expect(rig.controller.getSnapshot().pressStartedAt).toBe(1000);
    rig.clock.set(1100);
    rig.hub.emit({ type: "up", switchId: "primary", source: "keyboard", timestamp: 1100 });
    expect(rig.controller.getSnapshot().pressStartedAt).toBeNull();
    expect(rig.controller.getSnapshot().letterPauseStartedAt).toBe(1100);
  });
});
