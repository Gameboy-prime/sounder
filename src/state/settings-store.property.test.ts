import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { clampTimingConfig } from "../engine";
import {
  DEFAULT_SETTINGS,
  RESERVED_KEYS,
  SETTABLE_SOURCES,
  SETTINGS_KEY,
  TEXT_SCALE_MAX,
  TEXT_SCALE_MIN,
  VOICE_RANGE,
  isSafeTiming,
  migrateSettings,
  sanitiseSettings,
} from "./settings";
import { createSettingsStore } from "./settings-store";
import { memoryStorage } from "./test-helpers";
import type { Settings } from "./types";

function expectValid(s: Settings): void {
  expect(s.enabledSources.length).toBeGreaterThan(0);
  expect(s.enabledSources).toEqual(SETTABLE_SOURCES.filter((x) => s.enabledSources.includes(x)));
  expect(["one-switch", "two-switch"]).toContain(s.keyingMode);
  const keys = [s.keyboardKeys.primary, s.keyboardKeys.dot, s.keyboardKeys.dash];
  expect(new Set(keys).size).toBe(3);
  for (const key of keys) expect(RESERVED_KEYS).not.toContain(key);
  const clamped = clampTimingConfig({ ...s.timing, dotDashThresholdUnits: 2 });
  expect({ ...clamped, dotDashThresholdUnits: undefined }).toEqual({
    ...s.timing,
    dotDashThresholdUnits: undefined,
  });
  expect(isSafeTiming(s.timing)).toBe(true);
  expect(typeof s.adaptiveEnabled).toBe("boolean");
  expect(s.voiceURI === null || typeof s.voiceURI === "string").toBe(true);
  for (const value of [s.voiceRate, s.voicePitch]) {
    expect(value).toBeGreaterThanOrEqual(VOICE_RANGE.min);
    expect(value).toBeLessThanOrEqual(VOICE_RANGE.max);
  }
  expect(["tone", "sounder", "off"]).toContain(s.soundMode);
  expect(s.volume).toBeGreaterThanOrEqual(0);
  expect(s.volume).toBeLessThanOrEqual(1);
  expect(typeof s.vibration).toBe("boolean");
  expect([null, "telegraph", "high-contrast", "paper"]).toContain(s.theme);
  expect(s.textScale).toBeGreaterThanOrEqual(TEXT_SCALE_MIN);
  expect(s.textScale).toBeLessThanOrEqual(TEXT_SCALE_MAX);
  expect(["system", "on", "off"]).toContain(s.reducedMotion);
}

/** Values that look like stored settings of any version, with any field damaged. */
const storedValue = fc.oneof(
  fc.anything(),
  fc.record(
    {
      soundMode: fc.oneof(fc.constantFrom("tone", "sounder", "off"), fc.anything()),
      voiceURI: fc.oneof(fc.string(), fc.anything()),
      textScale: fc.oneof(fc.double(), fc.anything()),
      keyingMode: fc.oneof(fc.constantFrom("one-switch", "two-switch"), fc.anything()),
      enabledSources: fc.oneof(
        fc.array(fc.constantFrom("keyboard", "pointer", "gamepad", "x")),
        fc.anything(),
      ),
      keyboardKeys: fc.oneof(
        fc.record({ primary: fc.string(), dot: fc.string(), dash: fc.string() }),
        fc.anything(),
      ),
      timing: fc.oneof(
        fc.record({
          unitMs: fc.oneof(fc.double(), fc.integer()),
          longHoldThresholdUnits: fc.oneof(fc.double(), fc.integer()),
          letterPauseUnits: fc.oneof(fc.double(), fc.integer()),
          wordPauseUnits: fc.oneof(fc.constant(null), fc.double(), fc.integer()),
          minimumPressMs: fc.oneof(fc.double(), fc.integer()),
        }),
        fc.anything(),
      ),
      volume: fc.oneof(fc.double(), fc.anything()),
      theme: fc.oneof(fc.constantFrom(null, "telegraph", "high-contrast", "paper"), fc.anything()),
      reducedMotion: fc.anything(),
    },
    { requiredKeys: [] },
  ),
);

const validSettings: fc.Arbitrary<Settings> = fc
  .record({
    enabledSources: fc.subarray([...SETTABLE_SOURCES], { minLength: 1 }),
    keyingMode: fc.constantFrom("one-switch" as const, "two-switch" as const),
    unitMs: fc.integer({ min: 60, max: 1200 }),
    longHoldThresholdUnits: fc.integer({ min: 4, max: 20 }),
    letterPauseUnits: fc.integer({ min: 2, max: 12 }),
    wordPauseUnits: fc.option(fc.integer({ min: 6, max: 30 })),
    minimumPressMs: fc.integer({ min: 0, max: 500 }),
    adaptiveEnabled: fc.boolean(),
    voiceURI: fc.option(fc.string()),
    voiceRate: fc.double({ min: 0.5, max: 2, noNaN: true }),
    voicePitch: fc.double({ min: 0.5, max: 2, noNaN: true }),
    soundMode: fc.constantFrom("tone" as const, "sounder" as const, "off" as const),
    volume: fc.double({ min: 0, max: 1, noNaN: true }),
    vibration: fc.boolean(),
    theme: fc.constantFrom(null, "telegraph" as const, "high-contrast" as const, "paper" as const),
    textScale: fc.double({ min: 1, max: 2, noNaN: true }),
    reducedMotion: fc.constantFrom("system" as const, "on" as const, "off" as const),
  })
  .filter((r) => r.minimumPressMs < 2 * r.unitMs)
  .map(
    ({
      unitMs,
      longHoldThresholdUnits,
      letterPauseUnits,
      wordPauseUnits,
      minimumPressMs,
      ...rest
    }) => ({
      ...rest,
      keyboardKeys: DEFAULT_SETTINGS.keyboardKeys,
      timing: { unitMs, longHoldThresholdUnits, letterPauseUnits, wordPauseUnits, minimumPressMs },
    }),
  );

describe("settings migration", () => {
  // Feature: settings-and-learn, Property 1: Settings migration always yields valid settings
  it("Property 1: any stored value of version 0 to 2 migrates to valid current settings", () => {
    fc.assert(
      fc.property(storedValue, fc.integer({ min: 0, max: 2 }), (value, version) => {
        let settings: Settings | undefined;
        expect(() => {
          settings = migrateSettings(value);
        }).not.toThrow();
        expectValid(settings ?? DEFAULT_SETTINGS);
        // Through the store too, as a page load would read it.
        const storage = memoryStorage({
          [SETTINGS_KEY]: JSON.stringify({ state: value, version }),
        });
        expectValid(createSettingsStore(storage).getSettings());
      }),
      { numRuns: 200 },
    );
  });

  // Feature: settings-and-learn, Property 2: Settings round trip
  it("Property 2: valid settings survive storing and reading back unchanged", () => {
    fc.assert(
      fc.property(validSettings, (settings) => {
        expect(sanitiseSettings(JSON.parse(JSON.stringify(settings)))).toEqual(settings);
      }),
      { numRuns: 200 },
    );
  });
});
