import { describe, expect, it } from "vitest";
import {
  COMMAND_CODE,
  HOLD_MS,
  LETTER_PAUSE_MS,
  LONG_HOLD_MS,
  TAP_MS,
  createRig,
  keyLetterCode,
  keyText,
} from "./test-helpers";

/** A pointer operator who keys quicker than the defaults: 80 ms dots and 300 ms dashes. */
const QUICK_POINTER_DOT_MS = 80;
const QUICK_POINTER_DASH_MS = 300;

describe("compose controller: keying", () => {
  it("keys a letter into the message", () => {
    const rig = createRig();
    keyText(rig, "Hi");
    expect(rig.controller.getSnapshot().composer.message).toBe("Hi");
    expect(rig.controller.getSnapshot().announcement.text).toBe("Letter I");
  });

  it("requests no frame while idle, and at most one while pending", () => {
    const rig = createRig();
    expect(rig.scheduler.requested).toBe(0);
    rig.press(TAP_MS);
    expect(rig.scheduler.pending).toBe(1);
    rig.settle(LETTER_PAUSE_MS); // commits E, space armed, then word pause
    rig.settle(10_000);
    expect(rig.scheduler.pending).toBe(0);
    const requested = rig.scheduler.requested;
    rig.settle(1000);
    expect(rig.scheduler.requested).toBe(requested);
  });

  it("keeps ticking while a word space is armed, then goes idle", () => {
    const rig = createRig();
    keyText(rig, "E");
    expect(rig.scheduler.pending).toBe(1);
    rig.settle(9 * 240 + 100);
    expect(rig.scheduler.pending).toBe(0);
    expect(rig.controller.getSnapshot().composer.message).toBe("E ");
  });

  it("deletes with the keyed command code", () => {
    const rig = createRig();
    keyText(rig, "A");
    keyLetterCode(rig, COMMAND_CODE.deleteLetter);
    expect(rig.controller.getSnapshot().composer.message).toBe("");
  });

  it("re-exposes the alarm request", () => {
    const rig = createRig();
    let count = 0;
    rig.controller.onAlarm(() => count++);
    keyLetterCode(rig, COMMAND_CODE.alarm);
    expect(count).toBe(1);
  });

  it("rejects an unknown sequence with a cue and a tape entry", () => {
    const rig = createRig();
    keyLetterCode(rig, "......."); // seven dots matches nothing
    const snap = rig.controller.getSnapshot();
    expect(snap.composer.tape.some((e) => e.kind === "rejected")).toBe(true);
    expect(rig.sound.calls).toContain("rejected");
    expect(snap.composer.message).toBe("");
  });

  it("gives immediate sound feedback on down and up", () => {
    const rig = createRig();
    rig.press(TAP_MS);
    expect(rig.sound.calls.filter((c) => !c.startsWith("mode:")).slice(0, 5)).toEqual([
      "ensureRunning",
      "startSidetone",
      "sounderDown",
      "stopSidetone",
      "sounderUp",
    ]);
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
      rig.press(QUICK_POINTER_DOT_MS, { source: "pointer" });
      rig.press(QUICK_POINTER_DASH_MS, { source: "pointer" });
      rig.settle(2000);
    }
    const pointerTiming = rig.controller.getSnapshot().timing;
    rig.press(TAP_MS, { source: "keyboard" });
    expect(rig.controller.getSnapshot().activeSource).toBe("keyboard");
    expect(rig.controller.getSnapshot().timing.unitMs).toBe(240);
    expect(pointerTiming.unitMs).not.toBe(240);
  });

  it("uses the dot and dash switches in two-switch mode, including in the menu", () => {
    const rig = createRig();
    rig.settings.setKeyingMode("two-switch");
    expect(rig.hub.modes).toContain("two-switch");
    rig.press(TAP_MS, { switchId: "dot" });
    rig.settle(100);
    rig.press(TAP_MS, { switchId: "dash" }); // a short press on the dash switch is still a dash
    rig.settle(100);
    expect(rig.controller.getSnapshot().sequence).toEqual(["dot", "dash"]);
    rig.settle(LETTER_PAUSE_MS);
    expect(rig.controller.getSnapshot().composer.message).toBe("A");
    rig.press(LONG_HOLD_MS, { switchId: "dot" });
    expect(rig.controller.getSnapshot().menu.open).toBe(true);
    rig.press(TAP_MS, { switchId: "dot" });
    expect(rig.controller.getSnapshot().menu.index).toBe(1);
    rig.press(TAP_MS, { switchId: "dash" }); // dash switch chooses, however briefly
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

  it("a dash keyed with a hold is read as a dash", () => {
    const rig = createRig();
    rig.press(HOLD_MS);
    expect(rig.controller.getSnapshot().sequence).toEqual(["dash"]);
  });
});
