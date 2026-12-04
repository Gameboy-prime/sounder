import { describe, expect, it } from "vitest";
import type { SwitchEvent } from "../../input";
import { ALARM_SPEECH, ALARM_STOPPED_TEXT } from "./alarm-controller";
import { createAlarmRig } from "./test-helpers";

function count(calls: readonly string[], name: string): number {
  return calls.filter((c) => c === name).length;
}

describe("alarm controller routing", () => {
  it("forwards switch events to the screens while idle", () => {
    const rig = createAlarmRig();
    rig.down();
    rig.clock.set(1100);
    rig.up();
    expect(rig.screenEvents.map((e) => e.type)).toEqual(["down", "up"]);
    expect(rig.controller.getSnapshot().active).toBe(false);
  });

  it("is the hub's only subscriber, and the screen hub's start and stop leave the hub alone", () => {
    const rig = createAlarmRig();
    rig.controller.screenHub.start();
    rig.controller.screenHub.stop();
    expect(rig.hub.started).toBe(false);
    expect(rig.hub.stopCount).toBe(0);
    rig.controller.screenHub.setSwitchingMode("two-switch");
    expect(rig.hub.modes).toEqual(["two-switch"]);
  });

  it("delivers nothing to the screens while the Alarm is active", () => {
    const rig = createAlarmRig();
    rig.controller.raise();
    for (let i = 0; i < 5; i++) {
      rig.down();
      rig.clock.set(rig.clock.now() + 150);
      rig.up();
      rig.clock.set(rig.clock.now() + 300);
    }
    expect(rig.screenEvents).toEqual([]);
    expect(rig.controller.getSnapshot().active).toBe(true);
  });

  it("calls ensureRunning on each down during the Alarm", () => {
    const rig = createAlarmRig();
    rig.controller.raise();
    rig.down();
    rig.clock.set(rig.clock.now() + 100);
    rig.up();
    rig.down();
    expect(count(rig.sound.calls, "ensureRunning")).toBe(2);
  });
});

describe("alarm controller raise", () => {
  it("starts the alarm sound once and speaks once, after the overlay is shown", () => {
    const rig = createAlarmRig();
    rig.controller.raise();
    const snap = rig.controller.getSnapshot();
    expect(snap.active).toBe(true);
    expect(snap.raiseId).toBe(1);
    expect(count(rig.sound.calls, "startAlarm")).toBe(1);
    // Nothing spoken before the overlay has rendered.
    expect(rig.speaker.spoken).toEqual([]);
    rig.controller.overlayShown(1);
    rig.controller.overlayShown(1);
    expect(rig.speaker.spoken).toEqual([ALARM_SPEECH]);
  });

  it("starts the alarm sound whatever the sound mode", () => {
    const rig = createAlarmRig();
    rig.sound.setMode("off");
    rig.controller.raise();
    expect(count(rig.sound.calls, "startAlarm")).toBe(1);
    expect(rig.controller.getSnapshot().soundStatus).toBe("playing");
  });

  it("a second raise while active repeats nothing", () => {
    const rig = createAlarmRig();
    let interrupts = 0;
    rig.controller.screenHub.onInterrupt(() => void interrupts++);
    rig.controller.raise();
    rig.controller.overlayShown(1);
    rig.controller.raise();
    rig.controller.overlayShown(1);
    rig.controller.overlayShown(2);
    expect(rig.controller.getSnapshot().raiseId).toBe(1);
    expect(count(rig.sound.calls, "startAlarm")).toBe(1);
    expect(rig.speaker.spoken).toEqual([ALARM_SPEECH]);
    expect(interrupts).toBe(1);
  });

  it("never speaks when speech is unavailable, and says so in the snapshot", () => {
    const rig = createAlarmRig({ speechAvailable: false });
    rig.controller.raise();
    rig.controller.overlayShown(1);
    expect(rig.speaker.spoken).toEqual([]);
    expect(rig.controller.getSnapshot().speechUnavailable).toBe(true);
  });

  it("calls the interrupt listeners at once when raised outside a dispatch", () => {
    const rig = createAlarmRig();
    let interrupts = 0;
    rig.controller.screenHub.onInterrupt(() => void interrupts++);
    rig.controller.raise();
    expect(interrupts).toBe(1);
  });

  it("defers the interrupts to the end of the hub dispatch when raised inside one", () => {
    const rig = createAlarmRig();
    const order: string[] = [];
    rig.controller.screenHub.subscribe((event) => {
      order.push(`screen:${event.type}:start`);
      if (event.type === "down") rig.controller.raise();
      order.push(`screen:${event.type}:end`);
    });
    rig.controller.screenHub.onInterrupt(() => void order.push("interrupt"));
    rig.down();
    expect(order).toEqual(["screen:down:start", "screen:down:end", "interrupt"]);
    expect(rig.controller.getSnapshot().active).toBe(true);
  });

  it("treats a press that was down at the raise as pre-alarm: it never stops the Alarm and its up does not leak", () => {
    const rig = createAlarmRig();
    rig.controller.screenHub.subscribe((event) => {
      if (event.type === "down") rig.controller.raise();
    });
    rig.down();
    expect(rig.controller.getSnapshot().pressIgnored).toBe(true);
    // Held for three long holds: no frames, no stop.
    expect(rig.scheduler.pending).toBe(0);
    rig.clock.set(rig.clock.now() + 3 * rig.longHoldMs);
    rig.scheduler.runFrame();
    rig.up();
    expect(rig.controller.getSnapshot().active).toBe(true);
    expect(rig.controller.getSnapshot().pressIgnored).toBe(false);
    expect(rig.screenEvents.map((e) => e.type)).toEqual(["down"]);
    expect(count(rig.sound.calls, "stopAlarm")).toBe(0);
  });
});

describe("alarm controller stop", () => {
  it("a long hold begun during the Alarm stops it while the switch is still down", () => {
    const rig = createAlarmRig();
    rig.controller.raise();
    rig.down();
    const snap = rig.controller.getSnapshot();
    expect(snap.holdElapsedMs).toBe(0);
    expect(snap.longHoldMs).toBe(rig.longHoldMs);
    rig.advance(rig.longHoldMs - 1);
    expect(rig.controller.getSnapshot().active).toBe(true);
    expect(rig.controller.getSnapshot().holdElapsedMs).toBe(rig.longHoldMs - 1);
    rig.advance(1);
    const stopped = rig.controller.getSnapshot();
    expect(stopped.active).toBe(false);
    expect(stopped.holdElapsedMs).toBeNull();
    expect(count(rig.sound.calls, "stopAlarm")).toBe(1);
    expect(rig.speaker.calls.at(-1)).toBe("cancel");
    expect(stopped.stoppedAnnouncement.text).toBe(ALARM_STOPPED_TEXT);
    // The release of the stopping press never reaches the screen.
    rig.clock.set(rig.clock.now() + 200);
    rig.up();
    expect(rig.screenEvents).toEqual([]);
    // The next press goes to the screen again.
    rig.clock.set(rig.clock.now() + 500);
    rig.down();
    expect(rig.screenEvents.map((e) => e.type)).toEqual(["down"]);
  });

  it("taps and holds shorter than the long hold leave the Alarm active", () => {
    const rig = createAlarmRig();
    rig.controller.raise();
    for (const ms of [100, 300, rig.longHoldMs - 10]) {
      rig.down();
      rig.advance(ms);
      rig.up();
      rig.clock.set(rig.clock.now() + 400);
    }
    expect(rig.controller.getSnapshot().active).toBe(true);
    expect(count(rig.sound.calls, "stopAlarm")).toBe(0);
  });

  it("a release past the long hold with no frame in between still stops it, and is consumed", () => {
    const rig = createAlarmRig();
    rig.controller.raise();
    rig.down();
    rig.clock.set(rig.clock.now() + rig.longHoldMs + 50);
    rig.up();
    expect(rig.controller.getSnapshot().active).toBe(false);
    expect(rig.screenEvents).toEqual([]);
    expect(count(rig.sound.calls, "stopAlarm")).toBe(1);
  });

  it("the stop button stops it, and the release of a press in progress is swallowed", () => {
    const rig = createAlarmRig();
    rig.controller.raise();
    rig.down();
    rig.controller.stopFromButton();
    expect(rig.controller.getSnapshot().active).toBe(false);
    expect(count(rig.sound.calls, "stopAlarm")).toBe(1);
    expect(rig.speaker.calls.at(-1)).toBe("cancel");
    expect(rig.controller.getSnapshot().stoppedAnnouncement.text).toBe(ALARM_STOPPED_TEXT);
    rig.clock.set(rig.clock.now() + 100);
    rig.up();
    expect(rig.screenEvents).toEqual([]);
  });

  it("announces each stop with a new id", () => {
    const rig = createAlarmRig();
    rig.controller.raise();
    rig.controller.stopFromButton();
    const first = rig.controller.getSnapshot().stoppedAnnouncement;
    rig.controller.raise();
    rig.controller.stopFromButton();
    const second = rig.controller.getSnapshot().stoppedAnnouncement;
    expect(second.text).toBe(ALARM_STOPPED_TEXT);
    expect(second.id).toBeGreaterThan(first.id);
    expect(rig.controller.getSnapshot().raiseId).toBe(2);
  });

  it("shows the stop in the status line until the next press", () => {
    const rig = createAlarmRig();
    rig.controller.raise();
    expect(rig.controller.getSnapshot().stoppedNotice).toBeNull();
    rig.controller.stopFromButton();
    expect(rig.controller.getSnapshot().stoppedNotice?.text).toBe(ALARM_STOPPED_TEXT);
    // A press that reaches a screen ends it.
    rig.down();
    expect(rig.controller.getSnapshot().stoppedNotice).toBeNull();
    // The spoken announcement stays as it was: the live region is not undone by a press.
    expect(rig.controller.getSnapshot().stoppedAnnouncement.text).toBe(ALARM_STOPPED_TEXT);
  });

  it("raising the Alarm again ends the stop line", () => {
    const rig = createAlarmRig();
    rig.controller.raise();
    rig.controller.stopFromButton();
    rig.controller.raise();
    expect(rig.controller.getSnapshot().stoppedNotice).toBeNull();
  });

  it("the Alarm stays through a long idle time: nothing is timed", () => {
    const rig = createAlarmRig();
    rig.controller.raise();
    rig.clock.set(rig.clock.now() + 60_000);
    rig.scheduler.runFrame();
    expect(rig.controller.getSnapshot().active).toBe(true);
    expect(rig.scheduler.requested).toBe(0);
  });

  it("two-switch dot and dash long holds both stop it", () => {
    for (const switchId of ["dot", "dash"] as const) {
      const rig = createAlarmRig();
      rig.controller.raise();
      rig.down({ switchId });
      rig.advance(rig.longHoldMs);
      expect(rig.controller.getSnapshot().active).toBe(false);
      rig.up({ switchId });
      expect(rig.screenEvents).toEqual([]);
    }
  });

  it("uses the effective long hold of the press's own source", () => {
    const rig = createAlarmRig();
    const pointerHold = rig.session.effective("pointer").longHoldThresholdMs;
    rig.controller.raise();
    rig.down({ source: "pointer" });
    expect(rig.controller.getSnapshot().longHoldMs).toBe(pointerHold);
    rig.advance(pointerHold);
    expect(rig.controller.getSnapshot().active).toBe(false);
  });
});

describe("alarm controller frames", () => {
  it("requests frames one at a time only while a live press is down", () => {
    const rig = createAlarmRig();
    expect(rig.scheduler.requested).toBe(0);
    rig.controller.raise();
    expect(rig.scheduler.pending).toBe(0);
    rig.down();
    expect(rig.scheduler.pending).toBe(1);
    rig.advance(16);
    expect(rig.scheduler.pending).toBe(1);
    rig.advance(16);
    expect(rig.scheduler.pending).toBe(1);
    rig.up();
    expect(rig.scheduler.pending).toBe(0);
    rig.clock.set(rig.clock.now() + 5_000);
    rig.scheduler.runFrame();
    expect(rig.scheduler.pending).toBe(0);
  });

  it("takes each tick's time from the injected clock", () => {
    const rig = createAlarmRig();
    rig.controller.raise();
    rig.down();
    rig.clock.set(rig.clock.now() + 333);
    rig.scheduler.runFrame();
    expect(rig.controller.getSnapshot().holdElapsedMs).toBe(333);
  });

  it("requests no frame while idle, even with the switch down", () => {
    const rig = createAlarmRig();
    rig.down();
    expect(rig.scheduler.pending).toBe(0);
  });
});

describe("alarm controller forced release", () => {
  it("listens for blur and visibilitychange in the capture phase", () => {
    const rig = createAlarmRig();
    expect(rig.windowTarget.registered).toEqual([
      expect.objectContaining({ type: "blur", capture: true }),
    ]);
    expect(rig.documentTarget.registered).toEqual([
      expect.objectContaining({ type: "visibilitychange", capture: true }),
    ]);
    rig.controller.stop();
    expect(rig.windowTarget.registered).toEqual([]);
    expect(rig.documentTarget.registered).toEqual([]);
  });

  it("a blur ends the press as a cancel, never as a stop", () => {
    const rig = createAlarmRig();
    // The hub's own bubble-phase listener releases the press after ours.
    rig.windowTarget.addEventListener("blur", () => rig.up());
    rig.controller.raise();
    rig.down();
    rig.advance(rig.longHoldMs - 100);
    rig.windowTarget.dispatch("blur");
    expect(rig.controller.getSnapshot().active).toBe(true);
    expect(rig.controller.getSnapshot().holdElapsedMs).toBeNull();
    expect(rig.scheduler.pending).toBe(0);
    rig.advance(5_000);
    expect(rig.controller.getSnapshot().active).toBe(true);
    expect(rig.screenEvents).toEqual([]);
    expect(count(rig.sound.calls, "stopAlarm")).toBe(0);
  });

  it("a hidden tab ends the press as a cancel; a visible one changes nothing", () => {
    const rig = createAlarmRig();
    rig.controller.raise();
    rig.down();
    rig.documentTarget.dispatch("visibilitychange");
    expect(rig.controller.getSnapshot().holdElapsedMs).toBe(0);
    rig.documentTarget.visibilityState = "hidden";
    rig.documentTarget.dispatch("visibilitychange");
    expect(rig.controller.getSnapshot().holdElapsedMs).toBeNull();
    rig.advance(rig.longHoldMs * 2);
    expect(rig.controller.getSnapshot().active).toBe(true);
  });

  it("a blur after a long-hold stop still keeps the release from the screen", () => {
    const rig = createAlarmRig();
    rig.controller.raise();
    rig.down();
    rig.advance(rig.longHoldMs);
    expect(rig.controller.getSnapshot().active).toBe(false);
    rig.windowTarget.dispatch("blur");
    rig.up();
    expect(rig.screenEvents).toEqual([]);
  });
});

describe("alarm controller timing state", () => {
  it("never writes adaptive state", () => {
    const rig = createAlarmRig();
    const before = rig.session.timing("keyboard");
    const changes: number[] = [];
    rig.session.subscribe(() => void changes.push(1));
    rig.controller.raise();
    for (let i = 0; i < 20; i++) {
      rig.down();
      rig.advance(80 + i * 40);
      rig.up();
      rig.clock.set(rig.clock.now() + 300);
    }
    rig.down();
    rig.advance(rig.longHoldMs);
    rig.up();
    expect(rig.session.timing("keyboard")).toBe(before);
    expect(changes).toEqual([]);
  });

  it("publishes a snapshot when the alarm sound status changes", () => {
    const rig = createAlarmRig();
    rig.controller.raise();
    let emits = 0;
    rig.controller.subscribe(() => void emits++);
    rig.sound.setAlarmStatus("blocked");
    expect(emits).toBe(1);
    expect(rig.controller.getSnapshot().soundStatus).toBe("blocked");
    rig.sound.setAlarmStatus("playing");
    expect(rig.controller.getSnapshot().soundStatus).toBe("playing");
  });

  it("an up with no down is ignored and not forwarded", () => {
    const rig = createAlarmRig();
    const up: SwitchEvent = {
      type: "up",
      switchId: "primary",
      source: "keyboard",
      timestamp: 1000,
    };
    rig.hub.emit(up);
    expect(rig.screenEvents).toEqual([]);
    expect(rig.controller.getSnapshot().active).toBe(false);
  });
});
