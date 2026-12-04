import { beforeEach, describe, expect, it } from "vitest";
import { createGamepadScheduler } from "./gamepad-scheduler";
import { FakeEventTarget, FakeGamepadProvider, FakeScheduler } from "./test-helpers";

describe("gamepad scheduler", () => {
  let frames: FakeScheduler;
  let target: FakeEventTarget;
  let pads: FakeGamepadProvider;
  let ran: number;

  const scheduler = () => createGamepadScheduler({ frames, target, provider: pads.provider });
  const callback = () => void ran++;

  beforeEach(() => {
    frames = new FakeScheduler();
    target = new FakeEventTarget();
    pads = new FakeGamepadProvider();
    ran = 0;
  });

  it("asks the page for no frame while no gamepad is connected", () => {
    scheduler().requestFrame(callback);
    expect(frames.pendingCount).toBe(0);
    expect(target.listenerCount("gamepadconnected")).toBe(1);
  });

  it("asks for the frame as soon as a gamepad connects, once", () => {
    scheduler().requestFrame(callback);
    target.dispatch("gamepadconnected", {});
    expect(frames.pendingCount).toBe(1);
    target.dispatch("gamepadconnected", {});
    expect(frames.pendingCount).toBe(1);
    frames.tick();
    expect(ran).toBe(1);
    expect(target.listenerCount("gamepadconnected")).toBe(0);
  });

  it("asks for the frame at once while a gamepad is connected", () => {
    pads.set(0, []);
    scheduler().requestFrame(callback);
    expect(frames.pendingCount).toBe(1);
    expect(target.listenerCount("gamepadconnected")).toBe(0);
  });

  it("treats a gamepad marked not connected as absent", () => {
    pads.set(0, [], 4, false);
    scheduler().requestFrame(callback);
    expect(frames.pendingCount).toBe(0);
  });

  it("treats a provider that throws as no gamepad", () => {
    pads.throws = true;
    scheduler().requestFrame(callback);
    expect(frames.pendingCount).toBe(0);
  });

  it("cancels the wait for a connection and the frame it asked for", () => {
    const cancelWaiting = scheduler().requestFrame(callback);
    cancelWaiting();
    expect(target.listenerCount("gamepadconnected")).toBe(0);
    target.dispatch("gamepadconnected", {});
    expect(frames.pendingCount).toBe(0);

    const cancelAsked = scheduler().requestFrame(callback);
    target.dispatch("gamepadconnected", {});
    cancelAsked();
    frames.tick();
    expect(ran).toBe(0);
  });
});
