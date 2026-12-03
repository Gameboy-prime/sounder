import { describe, expect, it } from "vitest";
import { createSession } from "../compose";
import { DEFAULT_SETTINGS, timingConfigOf } from "../state";
import type { Settings } from "../state";
import { createSettingsApplier } from "./apply-settings";

function targets() {
  const calls: string[] = [];
  const session = createSession();
  const applier = createSettingsApplier({
    hub: {
      setEnabledSources: (sources) => void calls.push(`sources:${[...sources].join(",")}`),
      setSwitchingMode: (mode) => void calls.push(`mode:${mode}`),
      setKeyboardConfig: (config) => void calls.push(`keys:${config.primaryKey}`),
    },
    session,
    speaker: {
      setVoiceURI: (uri) => void calls.push(`voice:${uri}`),
      setVoiceOptions: ({ rate, pitch }) => void calls.push(`rate:${rate} pitch:${pitch}`),
    },
    sound: {
      setMode: (mode) => void calls.push(`sound:${mode}`),
      setVolume: (volume) => void calls.push(`volume:${volume}`),
    },
    haptics: { setEnabled: (on) => void calls.push(`vibration:${on}`) },
  });
  return { calls, session, applier };
}

describe("applying settings", () => {
  it("gives every service its stored setting before the first press", () => {
    const { calls, session, applier } = targets();
    const settings: Settings = {
      ...DEFAULT_SETTINGS,
      enabledSources: ["keyboard", "gamepad"],
      keyingMode: "two-switch",
      voiceRate: 1.5,
      soundMode: "sounder",
      volume: 0.4,
      vibration: false,
      timing: { ...DEFAULT_SETTINGS.timing, letterPauseUnits: 8 },
    };
    applier(settings);
    expect(calls).toEqual([
      "sources:keyboard,gamepad",
      "mode:two-switch",
      "keys:Space",
      "voice:null",
      "rate:1.5 pitch:1",
      "sound:sounder",
      "volume:0.4",
      "vibration:false",
    ]);
    expect(session.timing("keyboard").config).toEqual(timingConfigOf(settings.timing));
  });

  it("starts learning again when the unit changes, and keeps learning for other timing changes", () => {
    const { session, applier } = targets();
    applier(DEFAULT_SETTINGS);
    const learned = { history: [100], unitEstimate: 100, threshold: 200, calibrated: true };
    session.setAdaptive("keyboard", learned);
    applier({ ...DEFAULT_SETTINGS, timing: { ...DEFAULT_SETTINGS.timing, letterPauseUnits: 6 } });
    expect(session.timing("keyboard").adaptive).toBe(learned);
    applier({ ...DEFAULT_SETTINGS, timing: { ...DEFAULT_SETTINGS.timing, unitMs: 300 } });
    expect(session.timing("keyboard").adaptive?.calibrated).toBe(false);
    expect(session.timing("keyboard").adaptive?.unitEstimate).toBe(300);
  });

  it("with adaptive timing off, the session reads presses with the configured timing", () => {
    const { session, applier } = targets();
    applier({ ...DEFAULT_SETTINGS, adaptiveEnabled: false });
    expect(session.timing("pointer").adaptive).toBeNull();
  });
});
