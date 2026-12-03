import { describe, expect, it, vi } from "vitest";
import { createOfflineNoteStore } from "../state";
import { createPwaStatus } from "./pwa-status";
import type { PwaStatusDeps } from "./pwa-status";
import { fakeAdapter, fakeHub } from "./test-helpers";

function setup(overrides: Partial<PwaStatusDeps> = {}) {
  const hub = fakeHub();
  const fake = fakeAdapter();
  const seen = createOfflineNoteStore(null);
  let alarmActive = false;
  const saveCarryOver = vi.fn(() => fake.calls.push("saveCarryOver"));
  const status = createPwaStatus({
    adapter: fake.adapter,
    hub,
    seen,
    isAlarmActive: () => alarmActive,
    saveCarryOver,
    ...overrides,
  });
  return {
    status,
    hub,
    fake,
    seen,
    saveCarryOver,
    setAlarm: (value: boolean) => (alarmActive = value),
  };
}

describe("createPwaStatus", () => {
  it("starts the adapter once, even when started twice", () => {
    const { status, fake } = setup();
    status.start();
    status.stop();
    status.start();
    expect(fake.calls).toEqual(["start"]);
    expect(status.getSnapshot().registration).toBe("registered");
  });

  it("offline-ready shows the note, marks it seen once, and the next press release hides it", () => {
    const { status, fake, hub, seen } = setup();
    const markSeen = vi.spyOn(seen, "markSeen");
    status.start();
    fake.offlineReady();
    expect(status.getSnapshot()).toMatchObject({ readyNote: "shown", offlineReady: true });
    expect(status.getSnapshot().announcement?.text).toBe("Ready offline");
    expect(markSeen).toHaveBeenCalledTimes(1);
    hub.emit("down");
    expect(status.getSnapshot().readyNote).toBe("shown");
    hub.emit("up");
    expect(status.getSnapshot().readyNote).toBe("hidden");
    fake.offlineReady();
    expect(markSeen).toHaveBeenCalledTimes(1);
  });

  it("does not show the note when the seen flag is stored", () => {
    const seen = createOfflineNoteStore(null);
    seen.markSeen();
    const { status, fake } = setup({ seen });
    status.start();
    fake.offlineReady();
    expect(status.getSnapshot()).toMatchObject({
      readyNote: "hidden",
      offlineReady: true,
      announcement: null,
    });
  });

  it("saves the carry-over before applying the update, once", async () => {
    const { status, fake, saveCarryOver } = setup();
    status.start();
    fake.needRefresh();
    expect(status.getSnapshot().updateWaiting).toBe(true);
    status.requestUpdate();
    status.requestUpdate();
    await Promise.resolve();
    expect(saveCarryOver).toHaveBeenCalledTimes(1);
    expect(fake.calls).toEqual(["start", "saveCarryOver", "applyUpdate"]);
  });

  it("refuses an update while the Alarm is active", () => {
    const { status, fake, saveCarryOver, setAlarm } = setup();
    status.start();
    fake.needRefresh();
    setAlarm(true);
    status.requestUpdate();
    expect(saveCarryOver).not.toHaveBeenCalled();
    expect(fake.calls).toEqual(["start"]);
    setAlarm(false);
    status.requestUpdate();
    expect(fake.calls).toEqual(["start", "saveCarryOver", "applyUpdate"]);
  });

  it("a registration error marks the snapshot failed and shows no note", () => {
    const { status, fake } = setup();
    status.start();
    fake.registerError(new Error("blocked"));
    expect(status.getSnapshot()).toMatchObject({
      registration: "failed",
      readyNote: "hidden",
      announcement: null,
    });
  });

  it("stop unsubscribes from the hub", () => {
    const { status, hub } = setup();
    status.start();
    expect(hub.size).toBe(1);
    status.stop();
    expect(hub.size).toBe(0);
  });

  it("notifies subscribers only when the snapshot changes", () => {
    const { status, fake, hub } = setup();
    const listener = vi.fn();
    status.subscribe(listener);
    status.start();
    listener.mockClear();
    hub.emit("down");
    hub.emit("up");
    expect(listener).not.toHaveBeenCalled();
    fake.offlineReady();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("with a null adapter nothing fires and updates are ignored", () => {
    const saveCarryOver = vi.fn();
    const { status, hub } = setup({ adapter: null, saveCarryOver });
    status.start();
    hub.emit("down");
    hub.emit("up");
    status.requestUpdate();
    expect(status.getSnapshot()).toEqual({
      readyNote: "hidden",
      updateWaiting: false,
      offlineReady: false,
      registration: "none",
      announcement: null,
    });
    expect(saveCarryOver).not.toHaveBeenCalled();
  });
});
