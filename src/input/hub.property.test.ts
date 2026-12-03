import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { createHubRig, rawStreamArb, rawEventArb, type RawEvent } from "./test-helpers";
import type { SwitchEvent, SwitchSource } from "./types";

const SOURCES: SwitchSource[] = ["keyboard", "pointer", "gamepad", "blink"];
const enabledArb = fc.subarray(SOURCES).map((list) => new Set<SwitchSource>(list));

function expectWellFormed(events: readonly SwitchEvent[]): void {
  events.forEach((event, i) => {
    expect(event.type).toBe(i % 2 === 0 ? "down" : "up");
    if (i > 0)
      expect(event.timestamp).toBeGreaterThanOrEqual((events[i - 1] as SwitchEvent).timestamp);
    if (event.type === "up") {
      const down = events[i - 1] as SwitchEvent;
      expect(event.switchId).toBe(down.switchId);
      expect(event.source).toBe(down.source);
    }
  });
}

const downs = (events: readonly SwitchEvent[]) => events.filter((e) => e.type === "down").length;

describe("hub properties", () => {
  // Feature: switch-input, Property 1: Well-formed stream
  it("emits a strictly alternating, well-matched stream with non-decreasing timestamps", () => {
    fc.assert(
      fc.property(enabledArb, rawStreamArb, (enabled, stream) => {
        const rig = createHubRig({ enabledSources: enabled });
        for (const event of stream) rig.apply(event);
        expectWellFormed(rig.out.events);
        for (const event of rig.out.events) expect(enabled.has(event.source)).toBe(true);
      }),
      { numRuns: 300 },
    );
  });

  // Feature: switch-input, Property 2: No stuck press
  it("leaves no press in flight after a blur, a tab hide or a pointer cancel", () => {
    fc.assert(
      fc.property(rawStreamArb, (stream) => {
        const rig = createHubRig();
        let pointerId: number | null = null;
        const inFlight = () =>
          downs(rig.out.events) > rig.out.events.length - downs(rig.out.events);
        for (const event of stream) {
          const before = rig.out.events.length;
          const wasInFlight = inFlight();
          const holderBefore = rig.out.events.at(-1)?.source;
          const causeBefore = rig.hub.getReleaseCause();
          rig.apply(event);
          const added = rig.out.events.slice(before);

          if (
            event.kind === "pointerdown" &&
            added[0]?.type === "down" &&
            added[0].source === "pointer"
          ) {
            pointerId = event.pointerId;
          }

          const hides = event.kind === "blur" || (event.kind === "visibility" && event.hidden);
          if (hides) {
            expect(inFlight()).toBe(false);
            expect(added.map((e) => e.type)).toEqual(wasInFlight ? ["up"] : []);
            const expectedCause = event.kind === "blur" ? "window-blur" : "tab-hide";
            expect(rig.hub.getReleaseCause()).toBe(wasInFlight ? expectedCause : causeBefore);
            const last = rig.out.events.at(-1);
            expect(last === undefined || last.type === "up").toBe(true);
          } else if (event.kind === "visibility") {
            expect(added).toEqual([]);
          }

          const cancels = event.kind === "pointercancel" || event.kind === "lostpointercapture";
          if (
            cancels &&
            wasInFlight &&
            holderBefore === "pointer" &&
            pointerId === event.pointerId
          ) {
            expect(added.map((e) => e.type)).toEqual(["up"]);
            expect(inFlight()).toBe(false);
            expect(rig.hub.getReleaseCause()).toBe("pointer-cancel");
          }
          if ((cancels || event.kind === "pointerup") && !wasInFlight) expect(added).toEqual([]);
        }
      }),
      { numRuns: 300 },
    );
  });

  // Feature: switch-input, Property 3: Auto-repeat immunity
  it("is not changed by repeated keydown events inserted into a held key", () => {
    const insertionsArb = fc.array(fc.tuple(fc.nat(), fc.nat()), { maxLength: 30 });
    fc.assert(
      fc.property(enabledArb, rawStreamArb, insertionsArb, (enabled, raw, insertions) => {
        // Base stream has no repeats of its own.
        const base: RawEvent[] = raw.map((e) =>
          e.kind === "keydown" ? { ...e, repeat: false } : e,
        );
        // Mark which keys are held (non-repeat keydown seen, no keyup yet) after each position.
        const held: string[][] = [];
        const heldNow = new Set<string>();
        for (const e of base) {
          if (e.kind === "keydown") heldNow.add(e.code);
          if (e.kind === "keyup") heldNow.delete(e.code);
          held.push([...heldNow]);
        }
        const repeatsAfter = new Map<number, string[]>();
        for (const [pos, pick] of insertions) {
          if (base.length === 0) break;
          const index = pos % base.length;
          const keys = held[index] as string[];
          if (keys.length === 0) continue;
          const list = repeatsAfter.get(index) ?? [];
          list.push(keys[pick % keys.length] as string);
          repeatsAfter.set(index, list);
        }
        const withRepeats: RawEvent[] = [];
        base.forEach((e, i) => {
          withRepeats.push(e);
          for (const code of repeatsAfter.get(i) ?? []) {
            withRepeats.push({ kind: "keydown", code, repeat: true, dt: 0 });
          }
        });

        const a = createHubRig({ enabledSources: enabled });
        for (const e of base) a.apply(e);
        const b = createHubRig({ enabledSources: enabled });
        for (const e of withRepeats) b.apply(e);
        expect(b.out.events).toEqual(a.out.events);
      }),
      { numRuns: 300 },
    );
  });

  // Feature: switch-input, Property 4: Single flight
  it("never has more than one press in flight, whichever sources deliver", () => {
    fc.assert(
      fc.property(enabledArb, rawStreamArb, (enabled, stream) => {
        const rig = createHubRig({ enabledSources: enabled });
        for (const event of stream) {
          rig.apply(event);
          const balance = downs(rig.out.events) - (rig.out.events.length - downs(rig.out.events));
          expect([0, 1]).toContain(balance);
        }
      }),
      { numRuns: 300 },
    );
  });

  // Feature: switch-input, Property 5: Disabled sources are silent
  it("emits nothing from a disabled source, except the up that ends a press begun while it was enabled", () => {
    const opArb = fc.oneof(
      { weight: 5, arbitrary: rawEventArb.map((event) => ({ op: "raw" as const, event })) },
      { weight: 1, arbitrary: enabledArb.map((sources) => ({ op: "enable" as const, sources })) },
      // Direct pushes stand in for the blink source, which has no listeners of its own to stop.
      {
        weight: 2,
        arbitrary: fc
          .tuple(
            fc.constantFrom("down" as const, "up" as const),
            fc.constantFrom("primary" as const, "dot" as const),
          )
          .map(([type, switchId]) => ({ op: "push" as const, type, switchId })),
      },
    );
    fc.assert(
      fc.property(enabledArb, fc.array(opArb, { maxLength: 60 }), (initial, ops) => {
        const rig = createHubRig({ enabledSources: initial });
        const seen: Array<{ event: SwitchEvent; enabledAtEmission: boolean }> = [];
        rig.hub.subscribe((event) => {
          seen.push({ event, enabledAtEmission: rig.hub.getEnabledSources().has(event.source) });
        });
        for (const op of ops) {
          if (op.op === "raw") rig.apply(op.event);
          else if (op.op === "push") {
            rig.hub.push({
              type: op.type,
              switchId: op.switchId,
              source: "blink",
              timestamp: rig.clock.time,
            });
          } else rig.hub.setEnabledSources(op.sources);
          // A press never stays in flight for a source that is now disabled.
          const last = rig.out.events.at(-1);
          if (last?.type === "down")
            expect(rig.hub.getEnabledSources().has(last.source)).toBe(true);
        }
        let beganEnabled = false;
        for (const { event, enabledAtEmission } of seen) {
          if (event.type === "down") {
            expect(enabledAtEmission).toBe(true);
            beganEnabled = true;
          } else {
            expect(beganEnabled).toBe(true);
            beganEnabled = false;
          }
        }
        expectWellFormed(rig.out.events);
      }),
      { numRuns: 300 },
    );
  });

  // First source memory
  it("remembers the source of the first down, notifies once, and forgets on reset", () => {
    fc.assert(
      fc.property(enabledArb, rawStreamArb, (enabled, stream) => {
        const rig = createHubRig({ enabledSources: enabled });
        const notified: SwitchSource[] = [];
        rig.hub.onFirstSource((source) => notified.push(source));
        expect(rig.hub.getFirstSource()).toBeNull();
        for (const event of stream) {
          rig.apply(event);
          const firstDown = rig.out.events.find((e) => e.type === "down");
          expect(rig.hub.getFirstSource()).toBe(firstDown ? firstDown.source : null);
        }
        const firstDown = rig.out.events.find((e) => e.type === "down");
        expect(notified).toEqual(firstDown ? [firstDown.source] : []);
        rig.hub.resetFirstSource();
        expect(rig.hub.getFirstSource()).toBeNull();
      }),
      { numRuns: 200 },
    );
  });

  // Enabled sources round trip
  it("returns the enabled set it was given, as a copy, and notifies once per change", () => {
    fc.assert(
      fc.property(fc.array(enabledArb, { minLength: 1, maxLength: 8 }), (sets) => {
        const rig = createHubRig();
        const notified: ReadonlySet<SwitchSource>[] = [];
        rig.hub.onEnabledChange((s) => notified.push(s));
        sets.forEach((set, i) => {
          rig.hub.setEnabledSources(set);
          const got = rig.hub.getEnabledSources();
          expect([...got].sort()).toEqual([...set].sort());
          (got as Set<SwitchSource>).add("blink");
          (got as Set<SwitchSource>).delete("keyboard");
          expect([...rig.hub.getEnabledSources()].sort()).toEqual([...set].sort());
          expect(notified).toHaveLength(i + 1);
          expect([...(notified[i] as ReadonlySet<SwitchSource>)].sort()).toEqual([...set].sort());
        });
      }),
    );
  });
});
