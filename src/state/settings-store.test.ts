import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, SETTINGS_KEY, SETTINGS_VERSION } from "./settings";
import { createSettingsStore } from "./settings-store";
import { memoryStorage, throwingStorage } from "./test-helpers";

function stored(state: unknown, version: number): Storage {
  return memoryStorage({ [SETTINGS_KEY]: JSON.stringify({ state, version }) });
}

describe("settings store", () => {
  it("starts with the documented defaults on a new device", () => {
    expect(createSettingsStore(memoryStorage()).getSettings()).toEqual({
      enabledSources: ["keyboard", "pointer", "gamepad"],
      keyingMode: "one-switch",
      keyboardKeys: { primary: "Space", dot: "KeyF", dash: "KeyJ" },
      timing: {
        unitMs: 240,
        longHoldThresholdUnits: 7,
        letterPauseUnits: 4,
        wordPauseUnits: 9,
        minimumPressMs: 30,
      },
      adaptiveEnabled: true,
      voiceURI: null,
      voiceRate: 1,
      voicePitch: 1,
      soundMode: "tone",
      volume: 1,
      vibration: true,
      theme: null,
      textScale: 1,
      reducedMotion: "system",
    });
  });

  it("stores a change under sounder:v1 at version 2, and a new page reads it back", () => {
    const storage = memoryStorage();
    createSettingsStore(storage).setTheme("high-contrast");
    const raw = JSON.parse(storage.getItem(SETTINGS_KEY) ?? "null");
    expect(SETTINGS_KEY.startsWith("sounder:v1:")).toBe(true);
    expect(raw.version).toBe(2);
    expect(createSettingsStore(storage).getSettings().theme).toBe("high-contrast");
  });

  it("keeps a version 1 operator's sound, voice and keying mode and fills in the rest", () => {
    const storage = stored(
      { soundMode: "sounder", voiceURI: "v1-voice", textScale: 1.4, keyingMode: "two-switch" },
      1,
    );
    expect(createSettingsStore(storage).getSettings()).toEqual({
      ...DEFAULT_SETTINGS,
      soundMode: "sounder",
      voiceURI: "v1-voice",
      textScale: 1.4,
      keyingMode: "two-switch",
    });
  });

  it("raises a version 1 text size below 100 percent to 100 percent", () => {
    const storage = stored({ textScale: 0.5 }, 1);
    expect(createSettingsStore(storage).getSettings().textScale).toBe(1);
  });

  it.each([
    ["sound mode", { soundMode: "loud" }, "soundMode"],
    ["theme", { theme: "neon" }, "theme"],
    ["volume", { volume: "max" }, "volume"],
    [
      "switch keys",
      { keyboardKeys: { primary: "Enter", dot: "KeyF", dash: "KeyJ" } },
      "keyboardKeys",
    ],
    ["sources", { enabledSources: [] }, "enabledSources"],
  ] as const)("replaces a malformed %s alone and keeps the other fields", (_name, bad, field) => {
    const storage = stored({ ...DEFAULT_SETTINGS, vibration: false, ...bad }, 2);
    const settings = createSettingsStore(storage).getSettings();
    expect(settings[field]).toEqual(DEFAULT_SETTINGS[field]);
    expect(settings.vibration).toBe(false);
  });

  it("lowers a minimum press that would leave no possible tap", () => {
    const store = createSettingsStore(memoryStorage());
    store.setTiming({ ...DEFAULT_SETTINGS.timing, unitMs: 60, minimumPressMs: 300 });
    expect(store.getSettings().timing.minimumPressMs).toBe(110);
  });

  it("leaves a newer version in storage untouched and uses the defaults in memory", () => {
    const storage = stored({ theme: "paper" }, SETTINGS_VERSION + 1);
    const before = storage.getItem(SETTINGS_KEY);
    const store = createSettingsStore(storage);
    store.setVolume(0.5);
    expect(store.getSettings().theme).toBeNull();
    expect(store.getSettings().volume).toBe(0.5);
    expect(storage.getItem(SETTINGS_KEY)).toBe(before);
  });

  it("keeps settings in memory and says so when the device cannot save them", () => {
    const store = createSettingsStore(throwingStorage());
    store.setSoundMode("off");
    expect(store.getSettings().soundMode).toBe("off");
    expect(store.persistence()).toBe("memory-only");
    expect(createSettingsStore(memoryStorage()).persistence()).toBe("saved");
  });

  it("reset of voice, sound and display keeps the operator's switch and timing", () => {
    const store = createSettingsStore(memoryStorage());
    store.setKeyingMode("two-switch");
    store.setTiming({ ...DEFAULT_SETTINGS.timing, letterPauseUnits: 8 });
    store.setTheme("paper");
    store.setVolume(0.3);
    store.resetVoiceSoundDisplay();
    const settings = store.getSettings();
    expect(settings.keyingMode).toBe("two-switch");
    expect(settings.timing.letterPauseUnits).toBe(8);
    expect(settings.theme).toBeNull();
    expect(settings.volume).toBe(1);
  });

  it("survives corrupted JSON", () => {
    const storage = memoryStorage({ [SETTINGS_KEY]: "{not json" });
    expect(createSettingsStore(storage).getSettings()).toEqual(DEFAULT_SETTINGS);
  });

  it("tells subscribers about each change", () => {
    const store = createSettingsStore(memoryStorage());
    const seen: string[] = [];
    const off = store.subscribe((s) => seen.push(s.keyingMode));
    store.setKeyingMode("two-switch");
    off();
    store.setKeyingMode("one-switch");
    expect(seen).toEqual(["two-switch"]);
  });
});
