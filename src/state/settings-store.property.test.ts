import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { DEFAULT_COMPOSE_SETTINGS, sanitiseSettings } from "./settings-store";

describe("sanitiseSettings", () => {
  // Feature: compose-screen, Property 15: Malformed settings always sanitise to valid defaults
  it("Property 15: any input gives valid settings, and valid fields survive", () => {
    fc.assert(
      fc.property(fc.anything(), (value) => {
        const s = sanitiseSettings(value);
        expect(["tone", "sounder", "off"]).toContain(s.soundMode);
        expect(["one-switch", "two-switch"]).toContain(s.keyingMode);
        expect(s.textScale).toBeGreaterThanOrEqual(0.5);
        expect(s.textScale).toBeLessThanOrEqual(2);
        expect(s.voiceURI === null || typeof s.voiceURI === "string").toBe(true);
      }),
      { numRuns: 300 },
    );
    fc.assert(
      fc.property(
        fc.record({
          soundMode: fc.anything(),
          voiceURI: fc.oneof(fc.string(), fc.anything()),
          textScale: fc.oneof(fc.double({ noNaN: false }), fc.anything()),
          keyingMode: fc.anything(),
          extra: fc.anything(),
        }),
        (value) => {
          const s = sanitiseSettings(value);
          if (typeof value.voiceURI === "string") expect(s.voiceURI).toBe(value.voiceURI);
          else expect(s.voiceURI).toBeNull();
          if (value.soundMode !== "tone" && value.soundMode !== "sounder" && value.soundMode !== "off") {
            expect(s.soundMode).toBe(DEFAULT_COMPOSE_SETTINGS.soundMode);
          } else expect(s.soundMode).toBe(value.soundMode);
          if (typeof value.textScale === "number" && value.textScale >= 0.5 && value.textScale <= 2) {
            expect(s.textScale).toBe(value.textScale);
          }
          if (typeof value.textScale !== "number" || Number.isNaN(value.textScale)) {
            expect(s.textScale).toBe(1);
          }
        },
      ),
      { numRuns: 300 },
    );
  });
});
