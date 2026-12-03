import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { ComposerState } from "../compose";
import { decodeCarryOver, encodeCarryOver, toComposerState } from "./carry-over";

const textArb = fc.oneof(
  fc.string(),
  fc.string({ unit: "grapheme" }),
  fc.string({ unit: "binary" }),
);
const finite = fc.double({ noNaN: true, noDefaultInfinity: true });

const stateArb: fc.Arbitrary<ComposerState> = fc.record({
  message: textArb,
  log: fc.array(fc.record({ text: textArb, timestamp: finite, spokenAt: finite }), {
    maxLength: 20,
  }),
  tape: fc.constant([]),
});

describe("carry-over properties", () => {
  // Feature: offline-and-deploy, Property 7: Carry-over round trip
  it("Property 7: carry-over round trip", () => {
    fc.assert(
      fc.property(stateArb, (state) => {
        const carry = decodeCarryOver(encodeCarryOver(state));
        expect(carry).not.toBeNull();
        if (!carry) return;
        const restored = toComposerState(carry);
        expect(restored.message).toBe(state.message);
        expect(restored.log.map((entry) => entry.text)).toEqual(
          state.log.map((entry) => entry.text),
        );
        // JSON writes -0 as 0; numerically the same wall time.
        restored.log.forEach((entry, i) =>
          expect(entry.spokenAt === state.log[i]?.spokenAt).toBe(true),
        );
        expect(restored.tape).toEqual([]);
        const stamps = restored.log.map((entry) => entry.timestamp);
        for (let i = 0; i < stamps.length; i++) {
          expect(stamps[i]).toBeLessThan(0);
          if (i > 0) expect(stamps[i]).toBeGreaterThan(stamps[i - 1] as number);
        }
      }),
      { numRuns: 300 },
    );
  });

  // Feature: offline-and-deploy, Property 8: Carry-over decoding is total
  it("Property 8: carry-over decoding is total", () => {
    const valid = (state: ComposerState) =>
      JSON.parse(encodeCarryOver(state)) as Record<string, unknown>;
    const mutated = fc
      .tuple(
        stateArb,
        fc.constantFrom("v", "message", "log", "entry-text", "entry-spokenAt", "entry"),
        fc.oneof(fc.jsonValue(), fc.constant(undefined)),
      )
      .map(([state, field, replacement]) => {
        const value = valid(state);
        const log = value["log"] as Record<string, unknown>[];
        if (field.startsWith("entry") && log.length > 0) {
          if (field === "entry") log[0] = replacement as Record<string, unknown>;
          else (log[0] as Record<string, unknown>)[field.slice(6)] = replacement;
        } else value[field] = replacement;
        return JSON.stringify(value);
      });
    const nonFinite = stateArb.map((state) =>
      encodeCarryOver(state).replace(/"spokenAt":[^,}]+/, '"spokenAt":1e999'),
    );
    fc.assert(
      fc.property(fc.oneof(fc.json(), fc.string(), mutated, nonFinite), (raw) => {
        const result = decodeCarryOver(raw);
        if (result === null) return;
        expect(typeof result.message).toBe("string");
        for (const entry of result.log) {
          expect(typeof entry.text).toBe("string");
          expect(Number.isFinite(entry.spokenAt)).toBe(true);
        }
      }),
      { numRuns: 500 },
    );
  });
});
