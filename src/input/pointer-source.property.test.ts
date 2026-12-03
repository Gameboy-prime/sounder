import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { createPointerSource, type PointerSource } from "./pointer-source";
import {
  FakeClock,
  FakeEventTarget,
  FakeSwitchElement,
  RecordingSink,
  fakeEvent,
} from "./test-helpers";

function setup(attributes?: Record<string, string>) {
  const target = new FakeEventTarget();
  const out = new RecordingSink();
  const element = new FakeSwitchElement(attributes);
  const source: PointerSource = createPointerSource(target, new FakeClock(), out.sink);
  source.start();
  const send = (type: string, fields: Record<string, unknown>) => {
    const ev = fakeEvent({ target: element, ...fields });
    target.dispatch(type, ev);
    return ev;
  };
  return { out, element, send };
}

describe("pointer source properties", () => {
  it("an accepted pointerdown captures its pointerId once and prevents default, even if capture throws", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 1000 }),
        fc.constantFrom("mouse", "touch", "pen"),
        fc.boolean(),
        (pointerId, pointerType, throws) => {
          const { out, element, send } = setup();
          element.throwOnCapture = throws;
          const ev = send("pointerdown", { pointerId, pointerType, button: 0 });
          expect(ev.defaultPrevented).toBe(true);
          expect(out.events.map((e) => e.type)).toEqual(["down"]);
          expect(element.captured).toEqual(throws ? [] : [pointerId]);
        },
      ),
    );
  });

  it("switchId is dot or dash for those attribute values and primary otherwise, and the up matches the down", () => {
    const attrArb = fc.option(
      fc.oneof(fc.constantFrom("dot", "dash", "primary", "DOT", ""), fc.string({ maxLength: 6 })),
      { nil: undefined },
    );
    fc.assert(
      fc.property(attrArb, (attr) => {
        const { out, send } = setup(
          attr === undefined
            ? { "data-switch-target": "true" }
            : { "data-switch-target": "true", "data-switch-id": attr },
        );
        send("pointerdown", { pointerId: 1, pointerType: "touch", button: 0 });
        send("pointerup", { pointerId: 1 });
        const expected = attr === "dot" || attr === "dash" ? attr : "primary";
        expect(out.events.map((e) => e.switchId)).toEqual([expected, expected]);
      }),
    );
  });

  it("only the first pointer produces events until it ends", () => {
    const stepArb = fc.record({
      type: fc.constantFrom("pointerdown", "pointerup", "pointercancel", "lostpointercapture"),
      pointerId: fc.integer({ min: 1, max: 3 }),
    });
    fc.assert(
      fc.property(fc.array(stepArb, { maxLength: 40 }), (steps) => {
        const { out, send } = setup();
        let active: number | null = null;
        let expected = 0;
        for (const step of steps) {
          send(step.type, { pointerId: step.pointerId, pointerType: "touch", button: 0 });
          if (step.type === "pointerdown") {
            if (active === null) {
              active = step.pointerId;
              expected++;
            }
          } else if (active === step.pointerId) {
            active = null;
            expected++;
          }
          expect(out.events.length).toBe(expected);
        }
        out.events.forEach((e, i) => expect(e.type).toBe(i % 2 === 0 ? "down" : "up"));
      }),
    );
  });

  it("every pointer type is accepted with button 0, and a mouse with any other button is ignored", () => {
    fc.assert(
      fc.property(
        fc.constantFrom("mouse", "touch", "pen"),
        fc.integer({ min: 0, max: 4 }),
        (pointerType, button) => {
          const { out, element, send } = setup();
          const ev = send("pointerdown", { pointerId: 1, pointerType, button });
          const accepted = pointerType !== "mouse" || button === 0;
          expect(out.events.length).toBe(accepted ? 1 : 0);
          expect(element.captured.length).toBe(accepted ? 1 : 0);
          expect(ev.defaultPrevented).toBe(accepted);
        },
      ),
    );
  });
});
