import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { createGamepadSource } from "./gamepad-source";
import {
  FakeClock,
  FakeEventTarget,
  FakeGamepadProvider,
  FakeScheduler,
  RecordingSink,
} from "./test-helpers";
import { defaultGamepadConfig, type GamepadConfig, type SwitchingMode } from "./types";

const buttonArb = fc.integer({ min: 0, max: 3 });
const listArb = fc.option(fc.uniqueArray(buttonArb, { maxLength: 4 }), { nil: undefined });
const pressedArb = fc.uniqueArray(buttonArb, { maxLength: 4 });

function setup(mode: SwitchingMode, config: GamepadConfig) {
  const clock = new FakeClock();
  const scheduler = new FakeScheduler();
  const pads = new FakeGamepadProvider();
  const events = new FakeEventTarget();
  const out = new RecordingSink();
  pads.set(0, []);
  const source = createGamepadSource(events, scheduler, clock, pads.provider, out.sink, {
    mode,
    config,
  });
  source.start();
  const frame = () => {
    clock.time += 16;
    scheduler.tick();
  };
  frame(); // baseline
  return { out, pads, events, scheduler, frame, source };
}

describe("gamepad source properties", () => {
  it("an empty or absent button list accepts every button, a non-empty list only its indices", () => {
    fc.assert(
      fc.property(listArb, buttonArb, (buttons, button) => {
        const { out, pads, frame } = setup("one-switch", { buttons });
        pads.set(0, [button]);
        frame();
        const accepted = !buttons || buttons.length === 0 || buttons.includes(button);
        expect(out.events.length).toBe(accepted ? 1 : 0);
      }),
    );
  });

  it("one-switch mode emits primary; two-switch mode emits dot for dot buttons, dash for dash buttons, nothing otherwise", () => {
    fc.assert(
      fc.property(
        fc.constantFrom<SwitchingMode>("one-switch", "two-switch"),
        listArb,
        listArb,
        buttonArb,
        (mode, dotButtons, dashButtons, button) => {
          const { out, pads, frame } = setup(mode, { dotButtons, dashButtons });
          pads.set(0, [button]);
          frame();
          // A list that is left out falls back to the default: A (0) is dot, B (1) is dash.
          const dots = dotButtons ?? defaultGamepadConfig.dotButtons;
          const dashes = dashButtons ?? defaultGamepadConfig.dashButtons;
          const expected =
            mode === "one-switch"
              ? ["primary"]
              : dots?.includes(button)
                ? ["dot"]
                : dashes?.includes(button)
                  ? ["dash"]
                  : [];
          expect(out.events.map((e) => e.switchId)).toEqual(expected);
          if (out.events[0]) expect(out.events[0].source).toBe("gamepad");
        },
      ),
    );
  });

  it("emits alternating down and up, and the press ends exactly when the button that began it is released", () => {
    fc.assert(
      fc.property(fc.array(pressedArb, { maxLength: 40 }), (frames) => {
        const { out, pads, frame } = setup("one-switch", {});
        let previous: number[] = [];
        let holding: number | null = null;
        for (const pressed of frames) {
          const before = out.events.length;
          pads.set(0, pressed);
          frame();
          const added = out.events.slice(before);
          if (holding !== null && !pressed.includes(holding)) {
            // The starting button was released: the press ends in this frame.
            expect(added[0]?.type).toBe("up");
            holding = null;
          } else if (holding !== null) {
            expect(added).toEqual([]);
          }
          if (holding === null) {
            const fresh = pressed.filter((b) => !previous.includes(b));
            const down = added.find((e) => e.type === "down");
            expect(down !== undefined).toBe(fresh.length > 0);
            if (down) holding = Math.min(...fresh);
          }
          previous = pressed;
        }
        out.events.forEach((e, i) => expect(e.type).toBe(i % 2 === 0 ? "down" : "up"));
      }),
    );
  });

  it("an up is emitted at the frame where the holding gamepad disconnects, and polling continues", () => {
    fc.assert(
      fc.property(
        fc.boolean(),
        fc.boolean(),
        fc.integer({ min: 0, max: 5 }),
        (viaFlag, viaEvent, held) => {
          const { out, pads, events, scheduler, frame } = setup("one-switch", {});
          pads.set(0, [1]);
          frame();
          for (let i = 0; i < held; i++) frame();
          expect(out.events.map((e) => e.type)).toEqual(["down"]);
          if (viaFlag) pads.set(0, [1], 4, false);
          else pads.remove(0);
          if (viaEvent) events.dispatch("gamepaddisconnected", {});
          frame();
          expect(out.events.map((e) => e.type)).toEqual(["down", "up"]);
          expect(scheduler.pendingCount).toBe(1);
          frame();
          expect(out.events).toHaveLength(2);
        },
      ),
    );
  });

  it("buttons held when a gamepad connects fire only after a release and a new press", () => {
    fc.assert(
      fc.property(
        fc.uniqueArray(buttonArb, { minLength: 1, maxLength: 4 }),
        fc.integer({ min: 0, max: 4 }),
        (held, extraFrames) => {
          const { out, pads, events, frame } = setup("one-switch", {});
          pads.set(1, held);
          events.dispatch("gamepadconnected", {});
          frame();
          for (let i = 0; i < extraFrames; i++) frame();
          expect(out.events).toEqual([]);
          pads.set(1, []);
          frame();
          expect(out.events).toEqual([]);
          pads.set(1, [held[0] as number]);
          frame();
          expect(out.events.map((e) => e.type)).toEqual(["down"]);
        },
      ),
    );
  });
});
