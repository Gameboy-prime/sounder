import { describe, expect, it } from "vitest";
import { COMPOSE_SETTINGS_KEY, DEFAULT_COMPOSE_SETTINGS, createComposeSettingsStore } from "./settings-store";

function memoryStorage(initial: Record<string, string> = {}): Storage {
  const data = new Map(Object.entries(initial));
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (key) => data.get(key) ?? null,
    key: (index) => [...data.keys()][index] ?? null,
    removeItem: (key) => void data.delete(key),
    setItem: (key, value) => void data.set(key, value),
  };
}

describe("compose settings store", () => {
  it("has the documented defaults", () => {
    expect(createComposeSettingsStore(memoryStorage()).getSettings()).toEqual({
      soundMode: "tone",
      voiceURI: null,
      textScale: 1,
      keyingMode: "one-switch",
    });
    expect(DEFAULT_COMPOSE_SETTINGS.textScale).toBe(1);
  });

  it("persists under the sounder:v1 namespace with a version", () => {
    const storage = memoryStorage();
    const store = createComposeSettingsStore(storage);
    store.setSoundMode("sounder");
    store.setTextScale(1.5);
    const raw = JSON.parse(storage.getItem(COMPOSE_SETTINGS_KEY) ?? "null");
    expect(COMPOSE_SETTINGS_KEY.startsWith("sounder:v1:")).toBe(true);
    expect(raw.version).toBe(1);
    expect(raw.state).toMatchObject({ soundMode: "sounder", textScale: 1.5 });
    expect(createComposeSettingsStore(storage).getSettings().soundMode).toBe("sounder");
  });

  it("clamps text scale", () => {
    const store = createComposeSettingsStore(memoryStorage());
    store.setTextScale(9);
    expect(store.getSettings().textScale).toBe(2);
    store.setTextScale(0);
    expect(store.getSettings().textScale).toBe(0.5);
  });

  it("migrates an older version by sanitising it", () => {
    const storage = memoryStorage({
      [COMPOSE_SETTINGS_KEY]: JSON.stringify({ version: 0, state: { soundMode: "off", textScale: "big" } }),
    });
    const s = createComposeSettingsStore(storage).getSettings();
    expect(s.soundMode).toBe("off");
    expect(s.textScale).toBe(1);
  });

  it("falls back per field on bad stored values", () => {
    const storage = memoryStorage({
      [COMPOSE_SETTINGS_KEY]: JSON.stringify({ version: 1, state: { soundMode: "loud", keyingMode: "two-switch", textScale: 99 } }),
    });
    expect(createComposeSettingsStore(storage).getSettings()).toEqual({
      soundMode: "tone",
      voiceURI: null,
      textScale: 2,
      keyingMode: "two-switch",
    });
  });

  it("survives corrupted JSON", () => {
    const storage = memoryStorage({ [COMPOSE_SETTINGS_KEY]: "{not json" });
    expect(() => createComposeSettingsStore(storage)).not.toThrow();
    expect(createComposeSettingsStore(storage).getSettings()).toEqual(DEFAULT_COMPOSE_SETTINGS);
  });

  it("notifies subscribers", () => {
    const store = createComposeSettingsStore(memoryStorage());
    const seen: string[] = [];
    const off = store.subscribe((s) => seen.push(s.keyingMode));
    store.setKeyingMode("two-switch");
    off();
    store.setKeyingMode("one-switch");
    expect(seen).toEqual(["two-switch"]);
  });
});
