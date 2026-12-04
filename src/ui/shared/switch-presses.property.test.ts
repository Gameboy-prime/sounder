/**
 * Property test for shared press handling, over any mix of hub and raw-key downs and ups,
 * frames and alarm interrupts: a press is reported only when its down was seen, the sidetone
 * is on exactly while something is down, at most one frame is ever queued, and no frame is
 * held once everything is up and the screen wants none.
 */
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { createFakeSound } from "../../speech/test-helpers";
import type { SwitchEvent } from "../../input";
import { createFakeClock, createFakeHub, createFakeScheduler } from "./test-helpers";
import { createSwitchPresses } from "./switch-presses";
import type { FinishedPress, FinishedRawPress, RawKeySource } from "./switch-presses";

type Step =
  | { kind: "hub"; type: SwitchEvent["type"]; switchId: SwitchEvent["switchId"]; gap: number }
  | { kind: "raw"; type: "down" | "up"; code: "KeyA" | "KeyB"; gap: number }
  | { kind: "frame"; gap: number }
  | { kind: "interrupt"; gap: number };

const gap = fc.integer({ min: 0, max: 2000 });
const stepArb: fc.Arbitrary<Step> = fc.oneof(
  fc.record({
    kind: fc.constant("hub" as const),
    type: fc.constantFrom("down" as const, "up" as const),
    switchId: fc.constantFrom("primary" as const, "dot" as const, "dash" as const),
    gap,
  }),
  fc.record({
    kind: fc.constant("raw" as const),
    type: fc.constantFrom("down" as const, "up" as const),
    code: fc.constantFrom("KeyA" as const, "KeyB" as const),
    gap,
  }),
  fc.record({ kind: fc.constant("frame" as const), gap }),
  fc.record({ kind: fc.constant("interrupt" as const), gap }),
);

function rig(wantsFrames: boolean) {
  const hub = createFakeHub();
  const clock = createFakeClock(1000);
  const scheduler = createFakeScheduler();
  const sound = createFakeSound();
  const interruptListeners = new Set<() => void>();
  let raw: Parameters<RawKeySource["subscribe"]>[0] | null = null;
  const rawDown = new Map<string, number>();
  const presses: FinishedPress[] = [];
  const rawPresses: FinishedRawPress[] = [];
  const switchPresses = createSwitchPresses(
    {
      hub: {
        ...hub,
        onInterrupt(listener) {
          interruptListeners.add(listener);
          return () => void interruptListeners.delete(listener);
        },
      },
      clock,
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
      onPress: (press) => void presses.push(press),
      onRawPress: (press) => void rawPresses.push(press),
      acceptsRawKey: (code) => code === "KeyA",
      wantsFrames: () => wantsFrames,
      changed: () => undefined,
    },
  );
  switchPresses.start();

  function apply(step: Step): void {
    const at = clock.now() + step.gap;
    clock.set(at);
    if (step.kind === "hub") {
      hub.emit({ type: step.type, switchId: step.switchId, source: "keyboard", timestamp: at });
    } else if (step.kind === "raw") {
      // The raw key reader reports each key's up only after its own down, as the real one does.
      if (step.type === "down" && !rawDown.has(step.code)) {
        rawDown.set(step.code, at);
        raw?.onDown(step.code, at);
      } else if (step.type === "up" && rawDown.has(step.code)) {
        const downAt = rawDown.get(step.code) ?? at;
        rawDown.delete(step.code);
        raw?.onUp(step.code, at - downAt, at);
      }
    } else if (step.kind === "frame") {
      scheduler.runFrame();
    } else {
      for (const listener of [...interruptListeners]) listener();
    }
  }

  return { switchPresses, sound, scheduler, presses, rawPresses, apply };
}

describe("switch presses", () => {
  it("Feature: code-health, Property 5: presses, sidetone and frames follow the switch", () => {
    fc.assert(
      fc.property(fc.boolean(), fc.array(stepArb, { maxLength: 60 }), (wantsFrames, steps) => {
        const r = rig(wantsFrames);
        for (const step of steps) {
          r.apply(step);
          const down = r.switchPresses.pressStartedAt() !== null;
          const sidetone = r.sound.calls.filter((c) => c.endsWith("Sidetone")).at(-1);
          expect(sidetone === "startSidetone").toBe(down);
          expect(r.scheduler.pending).toBeLessThanOrEqual(1);
          if (!down && !wantsFrames) expect(r.scheduler.pending).toBe(0);
        }
        for (const press of r.presses) expect(press.upAt).toBeGreaterThanOrEqual(press.downAt);
        for (const press of r.rawPresses) expect(press.code).toBe("KeyA");
      }),
      { numRuns: 300 },
    );
  });
});
