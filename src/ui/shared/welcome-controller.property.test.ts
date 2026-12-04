import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { createPressRig } from "./test-helpers";
import type { PressRig } from "./test-helpers";
import { createWelcomeController } from "./welcome-controller";
import type { WelcomeController } from "./welcome-controller";

function startWelcome(reducedMotion = false): { rig: PressRig; controller: WelcomeController } {
  const rig = createPressRig();
  const controller = createWelcomeController({
    hub: rig.hub,
    clock: rig.clock,
    scheduler: rig.scheduler,
    sound: rig.sound,
    reducedMotion: () => reducedMotion,
  });
  controller.start();
  return { rig, controller };
}

type Step =
  { readonly kind: "frame"; readonly ms: number } | { readonly kind: "press"; ms: number };

const steps = fc.array(
  fc.oneof(
    fc.record({ kind: fc.constant("frame" as const), ms: fc.integer({ min: 1, max: 3000 }) }),
    fc.record({ kind: fc.constant("press" as const), ms: fc.integer({ min: 1, max: 3000 }) }),
  ),
  { maxLength: 12 },
);

function apply(rig: PressRig, step: Step): void {
  if (step.kind === "frame") {
    rig.clock.set(rig.clock.now() + step.ms);
    rig.scheduler.runFrame();
  } else {
    rig.press(step.ms);
  }
}

describe("Welcome controller properties", () => {
  it("Feature: first-impressions, Property 11: an idle Welcome screen holds no frame", () => {
    fc.assert(
      fc.property(steps, (sequence) => {
        const { rig } = startWelcome();
        sequence.forEach((step) => apply(rig, step));
        // One press ends the demonstration; after it nothing may ask for a frame again.
        rig.press(100);
        const requested = rig.scheduler.requested;
        expect(rig.scheduler.pending).toBe(0);
        for (let i = 0; i < 5; i++) {
          rig.clock.set(rig.clock.now() + 1000);
          rig.scheduler.runFrame();
        }
        expect(rig.scheduler.requested).toBe(requested);
        expect(rig.scheduler.pending).toBe(0);
      }),
      { numRuns: 100 },
    );
  });

  it("Feature: first-impressions, Property 11: with reduced motion no frame is ever asked for", () => {
    fc.assert(
      fc.property(steps, (sequence) => {
        const { rig } = startWelcome(true);
        sequence.forEach((step) => apply(rig, step));
        rig.hub.emit({ type: "down", switchId: "primary", source: "keyboard", timestamp: 0 });
        rig.hub.emit({ type: "up", switchId: "primary", source: "keyboard", timestamp: 50 });
        // A press asks for a frame only while it is down, and its up cancels it.
        expect(rig.scheduler.pending).toBe(0);
      }),
      { numRuns: 100 },
    );
  });

  it("Feature: first-impressions, Property 12: every press publishes feedback before the handler returns", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 100_000 }), (startMs) => {
        const rig = createPressRig(startMs);
        const controller = createWelcomeController({
          hub: rig.hub,
          clock: rig.clock,
          scheduler: rig.scheduler,
          sound: rig.sound,
          reducedMotion: () => false,
        });
        controller.start();
        const seen: (number | null)[] = [];
        controller.subscribe(() => seen.push(controller.getSnapshot().pressStartedAt));
        rig.down();
        expect(seen).toContain(startMs);
        expect(rig.sound.calls).toContain("startSidetone");
        expect(controller.getSnapshot().playing).toBe(false);
      }),
      { numRuns: 100 },
    );
  });
});

describe("Welcome controller", () => {
  it("starts on the first frame of the demonstration and moves on with the clock", () => {
    const { rig, controller } = startWelcome();
    const first = controller.getSnapshot().frame;
    expect(first.tape).toEqual([]);
    rig.clock.set(rig.clock.now() + 1000);
    rig.scheduler.runFrame();
    expect(controller.getSnapshot().frame).not.toBe(first);
    expect(controller.getSnapshot().playing).toBe(true);
  });

  it("shows the complete frame at once under reduced motion and never moves", () => {
    const { rig, controller } = startWelcome(true);
    const snapshot = controller.getSnapshot();
    expect(snapshot.frame.message).toBe("Hi");
    expect(snapshot.frame.spokenLine).toBe("Hi");
    expect(snapshot.playing).toBe(false);
    expect(rig.scheduler.pending).toBe(0);
  });

  it("wakes on the release of the first press and not on its start", () => {
    const { rig, controller } = startWelcome();
    let woke = 0;
    controller.onWake(() => woke++);
    rig.down();
    expect(woke).toBe(0);
    rig.up(2500);
    expect(woke).toBe(1);
  });

  it("wakes on a press of any length", () => {
    for (const ms of [5, 150, 700, 2600]) {
      const { rig, controller } = startWelcome();
      let woke = 0;
      controller.onWake(() => woke++);
      rig.press(ms);
      expect(woke).toBe(1);
    }
  });

  it("stops the demonstration at the first press and keeps it stopped when the alarm takes the switch", () => {
    const { rig, controller } = startWelcome();
    rig.clock.set(rig.clock.now() + 2000);
    rig.scheduler.runFrame();
    const frozen = controller.getSnapshot().frame;
    rig.down();
    rig.hub.interrupt();
    rig.clock.set(rig.clock.now() + 5000);
    rig.scheduler.runFrame();
    expect(controller.getSnapshot().frame).toBe(frozen);
    expect(controller.getSnapshot().playing).toBe(false);
  });

  it("makes no sound of its own: only the press feedback every screen gives", () => {
    const { rig } = startWelcome();
    rig.clock.set(rig.clock.now() + 9000);
    rig.scheduler.runFrame();
    expect(rig.sound.calls).toEqual([]);
    rig.press(100);
    expect(rig.sound.calls).toEqual([
      "ensureRunning",
      "startSidetone",
      "sounderDown",
      "stopSidetone",
      "sounderUp",
    ]);
  });
});
