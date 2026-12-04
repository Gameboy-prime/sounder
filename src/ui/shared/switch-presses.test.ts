import { describe, expect, it } from "vitest";
import { createFakeSound } from "../../speech/test-helpers";
import { createFakeClock, createFakeHub, createFakeScheduler } from "./test-helpers";
import { createSwitchPresses } from "./switch-presses";
import type { FinishedRawPress, RawKeySource } from "./switch-presses";

function rig() {
  const hub = createFakeHub();
  const scheduler = createFakeScheduler();
  const sound = createFakeSound();
  let raw: Parameters<RawKeySource["subscribe"]>[0] | null = null;
  const rawPresses: FinishedRawPress[] = [];
  const presses = createSwitchPresses(
    {
      hub,
      clock: createFakeClock(1000),
      scheduler,
      sound,
      rawKeys: {
        subscribe(handlers) {
          raw = handlers;
          return () => void (raw = null);
        },
      },
    },
    {
      onPress: () => undefined,
      onRawPress: (press) => void rawPresses.push(press),
      acceptsRawKey: (code) => code === "KeyA",
      changed: () => undefined,
    },
  );
  presses.start();
  return {
    presses,
    sound,
    scheduler,
    rawPresses,
    raw: () => raw,
    hubDown: (at: number) =>
      hub.emit({ type: "down", switchId: "primary", source: "keyboard", timestamp: at }),
    hubUp: (at: number) =>
      hub.emit({ type: "up", switchId: "primary", source: "keyboard", timestamp: at }),
  };
}

describe("switch presses", () => {
  // The shrunk counter-example from Property 5: a raw key going down during a hub press must
  // not leave the sidetone off while the raw key is still held.
  it("keeps one press at a time, so a raw key pressed during a switch press gets no feedback", () => {
    const r = rig();
    r.hubDown(1000);
    r.raw()?.onDown("KeyA", 1000);
    r.hubUp(1000);
    expect(r.presses.pressStartedAt()).toBeNull();
    expect(r.sound.calls.filter((c) => c.endsWith("Sidetone"))).toEqual([
      "startSidetone",
      "stopSidetone",
    ]);
  });

  it("gives a raw key press the same feedback as the switch and reports it on release", () => {
    const r = rig();
    r.raw()?.onDown("KeyA", 1200);
    expect(r.presses.pressStartedAt()).toBe(1200);
    r.raw()?.onUp("KeyA", 700, 1900);
    expect(r.sound.calls).toEqual([
      "ensureRunning",
      "startSidetone",
      "sounderDown",
      "stopSidetone",
      "sounderUp",
    ]);
    expect(r.rawPresses).toEqual([{ code: "KeyA", durationMs: 700, upAt: 1900 }]);
  });

  it("ignores raw keys the screen does not read", () => {
    const r = rig();
    r.raw()?.onDown("KeyB", 1200);
    r.raw()?.onUp("KeyB", 700, 1900);
    expect(r.sound.calls).toEqual([]);
    expect(r.rawPresses).toEqual([]);
  });

  it("holds no frame once the switch is up and the screen wants none", () => {
    const r = rig();
    r.hubDown(1000);
    expect(r.scheduler.pending).toBe(1);
    r.hubUp(1100);
    expect(r.scheduler.pending).toBe(0);
  });
});
