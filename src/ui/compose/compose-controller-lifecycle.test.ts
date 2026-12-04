import { describe, expect, it } from "vitest";
import { createComposeController } from "./compose-controller";
import {
  COMMAND_CODE,
  HOLD_MS,
  LETTER_PAUSE_MS,
  LONG_HOLD_MS,
  TAP_MS,
  codeOf,
  createRig,
  keyCode,
  keyLetterCode,
  keyText,
} from "./test-helpers";

describe("compose controller: start and stop", () => {
  it("starts and stops the hub with its own lifecycle", () => {
    const rig = createRig();
    expect(rig.hub.started).toBe(true);
    rig.controller.stop();
    expect(rig.hub.started).toBe(false);
    expect(rig.hub.stopCount).toBe(1);
  });
});

describe("compose controller on a shared session", () => {
  it("a second controller on the same session sees the same message, log and adaptive state, with an initial keyer", () => {
    const rig = createRig();
    keyText(rig, "Hi");
    keyLetterCode(rig, COMMAND_CODE.speak); // "Hi" goes to the log
    keyText(rig, "H");
    keyCode(rig, codeOf("E")); // a pending dot, not yet a letter
    const first = rig.controller.getSnapshot();
    expect(first.composer.message).toBe("H");
    expect(first.sequence).toEqual(["dot"]);
    const adaptive = rig.session.timing("keyboard").adaptive;
    expect(adaptive?.history.length).toBeGreaterThan(0);
    rig.controller.stop();

    const second = createComposeController(rig.deps);
    second.start();
    const snapshot = second.getSnapshot();
    expect(snapshot.composer).toBe(first.composer);
    expect(snapshot.composer.log.map((entry) => entry.text)).toEqual(["Hi"]);
    expect(rig.session.timing("keyboard").adaptive).toBe(adaptive);
    expect(snapshot.timing).toEqual(first.timing);
    // Initial keyer: no pending sequence, no letter pause, no press, menu closed, nothing ticking.
    expect(snapshot.sequence).toEqual([]);
    expect(snapshot.letterPauseStartedAt).toBeNull();
    expect(snapshot.pressStartedAt).toBeNull();
    expect(snapshot.menu.open).toBe(false);
    expect(rig.scheduler.pending).toBe(0);

    // Keying goes on from the shared message, and keeps teaching the shared adaptive state.
    keyText(rig, "I");
    expect(second.getSnapshot().composer.message).toBe("Hi");
    expect(rig.session.getComposer().message).toBe("Hi");
    expect(rig.session.timing("keyboard").adaptive).not.toBe(adaptive);
    // The stopped controller saw none of it.
    expect(rig.controller.getSnapshot().composer.message).toBe("H");
    second.stop();
  });

  it("does not carry an armed word space into a new controller", () => {
    const rig = createRig();
    keyText(rig, "H"); // then a word space is armed
    expect(rig.scheduler.pending).toBe(1);
    rig.controller.stop();
    const second = createComposeController(rig.deps);
    second.start();
    rig.settle(10_000);
    expect(second.getSnapshot().composer.message).toBe("H");
    expect(rig.session.getComposer().message).toBe("H");
    second.stop();
  });

  it("starts a new controller with the menu closed when the last one left it open", () => {
    const rig = createRig();
    rig.press(LONG_HOLD_MS);
    expect(rig.controller.getSnapshot().menu.open).toBe(true);
    rig.controller.stop();
    const second = createComposeController(rig.deps);
    second.start();
    expect(second.getSnapshot().menu.open).toBe(false);
    // A dot now keys Morse rather than moving through the menu.
    rig.press(TAP_MS);
    expect(second.getSnapshot().sequence).toEqual(["dot"]);
    second.stop();
  });

  it("ignores an up with no matching down", () => {
    const rig = createRig();
    const before = rig.controller.getSnapshot();
    rig.hub.emit({ type: "up", switchId: "primary", source: "keyboard", timestamp: 1500 });
    const after = rig.controller.getSnapshot();
    expect(after.composer).toBe(before.composer);
    expect(after.sequence).toEqual([]);
    expect(rig.sound.calls).not.toContain("sounderUp");
    expect(rig.sound.calls).not.toContain("stopSidetone");
    expect(rig.scheduler.pending).toBe(0);
  });

  it("ignores the up of a press that began under the previous controller", () => {
    const rig = createRig();
    rig.hub.emit({ type: "down", switchId: "primary", source: "keyboard", timestamp: 1000 });
    rig.controller.stop();
    const second = createComposeController(rig.deps);
    second.start();
    rig.clock.set(1000 + HOLD_MS);
    rig.hub.emit({
      type: "up",
      switchId: "primary",
      source: "keyboard",
      timestamp: 1000 + HOLD_MS,
    });
    rig.settle(LETTER_PAUSE_MS);
    expect(second.getSnapshot().sequence).toEqual([]);
    expect(second.getSnapshot().composer.message).toBe("");
    expect(rig.session.getComposer().tape).toEqual([]);
    second.stop();
  });
});

describe("compose controller interrupt (the alarm takes the switch)", () => {
  /** A controller on the rig's fake hub plus an `onInterrupt` channel, as a ScreenHub gives. */
  function interruptibleRig() {
    const rig = createRig();
    rig.controller.stop();
    const interruptListeners = new Set<() => void>();
    const hub = {
      subscribe: rig.hub.subscribe,
      start: rig.hub.start,
      stop: rig.hub.stop,
      setSwitchingMode: rig.hub.setSwitchingMode,
      getFirstSource: rig.hub.getFirstSource,
      onInterrupt(listener: () => void) {
        interruptListeners.add(listener);
        return () => void interruptListeners.delete(listener);
      },
    };
    const controller = createComposeController({ ...rig.deps, hub });
    controller.start();
    const interrupt = () => {
      for (const listener of [...interruptListeners]) listener();
    };
    return { rig, controller, interrupt, interruptListeners };
  }

  it("drops the press in flight: its up keys nothing and the sidetone stops at once", () => {
    const { rig, controller, interrupt } = interruptibleRig();
    rig.hub.emit({ type: "down", switchId: "primary", source: "keyboard", timestamp: 1000 });
    expect(controller.getSnapshot().pressStartedAt).toBe(1000);
    rig.sound.calls.length = 0;
    interrupt();
    expect(rig.sound.calls).toEqual(["stopSidetone"]);
    expect(controller.getSnapshot().pressStartedAt).toBeNull();
    rig.clock.set(1000 + HOLD_MS);
    rig.hub.emit({
      type: "up",
      switchId: "primary",
      source: "keyboard",
      timestamp: 1000 + HOLD_MS,
    });
    rig.settle(LETTER_PAUSE_MS);
    expect(controller.getSnapshot().sequence).toEqual([]);
    expect(controller.getSnapshot().composer.message).toBe("");
    expect(controller.getSnapshot().composer.tape).toEqual([]);
    expect(rig.sound.calls).not.toContain("sounderUp");
  });

  it("clears the pending sequence, so no letter is committed afterwards", () => {
    const { rig, controller, interrupt } = interruptibleRig();
    keyCode(rig, codeOf("H")); // still pending
    expect(controller.getSnapshot().sequence).toHaveLength(4);
    interrupt();
    expect(controller.getSnapshot().sequence).toEqual([]);
    expect(controller.getSnapshot().letterPauseStartedAt).toBeNull();
    expect(rig.scheduler.pending).toBe(0);
    rig.settle(10_000);
    expect(controller.getSnapshot().composer.message).toBe("");
  });

  it("clears an armed word space", () => {
    const { rig, controller, interrupt } = interruptibleRig();
    keyText(rig, "E"); // a word space is armed
    expect(rig.scheduler.pending).toBe(1);
    interrupt();
    expect(rig.scheduler.pending).toBe(0);
    rig.settle(10_000);
    expect(controller.getSnapshot().composer.message).toBe("E");
  });

  it("closes the menu (and a confirmation) without an announcement", () => {
    const { rig, controller, interrupt } = interruptibleRig();
    keyText(rig, "A");
    rig.press(LONG_HOLD_MS);
    rig.press(TAP_MS);
    rig.press(TAP_MS);
    rig.press(TAP_MS); // Clear message
    rig.press(HOLD_MS); // asks first
    expect(controller.getSnapshot().menu.confirming).toBe(true);
    const announcement = controller.getSnapshot().announcement;
    interrupt();
    const snapshot = controller.getSnapshot();
    expect(snapshot.menu.open).toBe(false);
    expect(snapshot.menu.confirming).toBe(false);
    expect(snapshot.announcement).toBe(announcement);
    expect(snapshot.composer.message).toBe("A");
    // The next press keys Morse again, not the menu.
    rig.press(TAP_MS);
    expect(controller.getSnapshot().sequence).toEqual(["dot"]);
  });

  it("subscribes only while started", () => {
    const { controller, interruptListeners } = interruptibleRig();
    expect(interruptListeners.size).toBe(1);
    controller.stop();
    expect(interruptListeners.size).toBe(0);
  });

  it("still runs on the plain fake hub, which has no onInterrupt", () => {
    const rig = createRig();
    expect("onInterrupt" in rig.hub).toBe(false);
    keyText(rig, "E");
    expect(rig.controller.getSnapshot().composer.message).toBe("E");
  });
});
