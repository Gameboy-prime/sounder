import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { createKeyboardSource } from "./keyboard-source";
import {
  FakeClock,
  FakeEventTarget,
  RecordingSink,
  fakeEvent,
  type FakeEvent,
} from "./test-helpers";
import type { KeyboardConfig, SwitchingMode } from "./types";

const POOL = ["Space", "KeyF", "KeyJ", "KeyA", "KeyB", "Enter", "KeyK"] as const;
const modeArb = fc.constantFrom<SwitchingMode>("one-switch", "two-switch");

/** Three distinct keys from the pool. */
const configArb: fc.Arbitrary<KeyboardConfig> = fc
  .shuffledSubarray([...POOL], { minLength: 3, maxLength: 3 })
  .map(([primaryKey, dotKey, dashKey]) => ({
    primaryKey: primaryKey as string,
    dotKey: dotKey as string,
    dashKey: dashKey as string,
  }));

function configuredKeys(mode: SwitchingMode, config: KeyboardConfig): string[] {
  return mode === "one-switch" ? [config.primaryKey] : [config.dotKey, config.dashKey];
}

describe("keyboard source properties", () => {
  it("preventDefault is called on every configured key event and on nothing else; an editable target never starts a press and only ends one by keyup", () => {
    const eventArb = fc.record({
      type: fc.constantFrom("keydown", "keyup"),
      code: fc.constantFrom(...POOL),
      repeat: fc.boolean(),
      editable: fc.boolean(),
    });
    fc.assert(
      fc.property(
        modeArb,
        configArb,
        fc.array(eventArb, { maxLength: 40 }),
        (mode, config, events) => {
          const target = new FakeEventTarget();
          const out = new RecordingSink();
          const source = createKeyboardSource(target, new FakeClock(), out.sink, { mode, config });
          source.start();
          const keys = configuredKeys(mode, config);
          for (const e of events) {
            const before = out.events.length;
            // A keyup that ends the press in flight is delivered wherever focus is.
            const pressDown = out.events.length > 0 && out.events.at(-1)?.type === "down";
            const ev: FakeEvent = fakeEvent({
              code: e.code,
              repeat: e.type === "keydown" && e.repeat,
              target: e.editable ? { tagName: "INPUT" } : { tagName: "DIV" },
            });
            target.dispatch(e.type, ev);
            const expected = !e.editable && keys.includes(e.code);
            expect(ev.defaultPrevented).toBe(expected);
            if (e.editable && !(e.type === "keyup" && pressDown)) {
              expect(out.events.length).toBe(before);
            }
            if (e.editable && e.type === "keydown") expect(out.events.length).toBe(before);
            if (e.editable && out.events.length > before) {
              expect(out.events.at(-1)?.type).toBe("up");
            }
          }
        },
      ),
    );
  });

  it("a config or mode change mid-press ends the old press first, with the old switchId", () => {
    fc.assert(
      fc.property(
        modeArb,
        configArb,
        modeArb,
        configArb,
        fc.boolean(),
        (mode, config, nextMode, nextConfig, viaMode) => {
          const keys = configuredKeys(mode, config);
          const target = new FakeEventTarget();
          const out = new RecordingSink();
          const source = createKeyboardSource(target, new FakeClock(), out.sink, { mode, config });
          source.start();
          const code = keys[0] as string;
          target.dispatch("keydown", fakeEvent({ code, repeat: false }));
          const down = out.events[0];
          expect(down?.type).toBe("down");
          const changed = viaMode
            ? nextMode !== mode
            : JSON.stringify(nextConfig) !== JSON.stringify(config);
          if (viaMode) source.setMode(nextMode);
          else source.setConfig(nextConfig);
          if (changed) {
            expect(out.events).toHaveLength(2);
            expect(out.events[1]).toMatchObject({ type: "up", switchId: down?.switchId });
          } else {
            expect(out.events).toHaveLength(1);
          }
          // The output still alternates, whatever the new mapping does next.
          const activeMode = viaMode ? nextMode : mode;
          const activeConfig = viaMode ? config : changed ? nextConfig : config;
          for (const k of configuredKeys(activeMode, activeConfig)) {
            target.dispatch("keydown", fakeEvent({ code: k, repeat: false }));
            target.dispatch("keyup", fakeEvent({ code: k }));
          }
          out.events.forEach((e, i) => expect(e.type).toBe(i % 2 === 0 ? "down" : "up"));
        },
      ),
    );
  });

  it("configs with two equal keys are rejected and the previous config still decides events", () => {
    const dupArb = fc
      .tuple(fc.constantFrom(...POOL), fc.constantFrom(...POOL), fc.constantFrom(0, 1, 2))
      .map(([a, b, which]): KeyboardConfig => {
        if (which === 0) return { primaryKey: a, dotKey: a, dashKey: b };
        if (which === 1) return { primaryKey: a, dotKey: b, dashKey: a };
        return { primaryKey: b, dotKey: a, dashKey: a };
      });
    fc.assert(
      fc.property(modeArb, configArb, dupArb, (mode, config, bad) => {
        const target = new FakeEventTarget();
        const out = new RecordingSink();
        const source = createKeyboardSource(target, new FakeClock(), out.sink, { mode, config });
        source.start();
        expect(() => source.setConfig(bad)).toThrow();
        for (const code of POOL) {
          const ev = fakeEvent({ code, repeat: false });
          target.dispatch("keydown", ev);
          target.dispatch("keyup", fakeEvent({ code }));
          expect(ev.defaultPrevented).toBe(configuredKeys(mode, config).includes(code));
        }
        const downs = out.events.filter((e) => e.type === "down");
        expect(downs).toHaveLength(configuredKeys(mode, config).length);
      }),
    );
  });
});
