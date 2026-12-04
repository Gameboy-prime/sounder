import { describe, expect, it } from "vitest";
import { DEFAULT_PHRASES } from "../data";
import { PHRASES_KEY } from "./phrases";
import { createPhrasesStore } from "./phrases-store";
import { memoryStorage, throwingStorage } from "./test-helpers";

const stored = (phrases: unknown, version = 1) => JSON.stringify({ state: { phrases }, version });

describe("phrases store", () => {
  it("writes to sounder:v1:phrases with version 1 on a change", () => {
    const storage = memoryStorage();
    const store = createPhrasesStore(storage);
    expect(store.add("  Call   Anna ")).toEqual({
      ok: true,
      list: [...DEFAULT_PHRASES, "Call Anna"],
      index: 9,
    });
    expect(PHRASES_KEY).toBe("sounder:v1:phrases");
    const raw = JSON.parse(storage.getItem(PHRASES_KEY) ?? "null");
    expect(raw).toEqual({ state: { phrases: [...DEFAULT_PHRASES, "Call Anna"] }, version: 1 });
    expect(store.persistence()).toBe("saved");
  });

  it("reloads the list from the same storage", () => {
    const storage = memoryStorage();
    const first = createPhrasesStore(storage);
    first.moveUp(1);
    first.remove(8);
    expect(createPhrasesStore(storage).getPhrases()).toEqual([
      "No",
      "Yes",
      ...DEFAULT_PHRASES.slice(2, 8),
    ]);
  });

  it("starts with the defaults when nothing is stored", () => {
    const store = createPhrasesStore(memoryStorage());
    expect(store.getPhrases()).toEqual(DEFAULT_PHRASES);
    expect(store.persistence()).toBe("saved");
  });

  it("starts with an empty list when the stored list is empty", () => {
    const store = createPhrasesStore(memoryStorage({ [PHRASES_KEY]: stored([]) }));
    expect(store.getPhrases()).toEqual([]);
  });

  it("repairs a stored list with bad entries", () => {
    const storage = memoryStorage({
      [PHRASES_KEY]: stored([
        "  Hello  there",
        7,
        "",
        "hello there",
        "x".repeat(121),
        null,
        "Water",
      ]),
    });
    expect(createPhrasesStore(storage).getPhrases()).toEqual(["Hello there", "Water"]);
  });

  it("starts with the defaults for a malformed value", () => {
    for (const raw of [
      "{not json",
      "42",
      "null",
      JSON.stringify({ state: "x", version: 1 }),
      stored("x"),
    ]) {
      expect(createPhrasesStore(memoryStorage({ [PHRASES_KEY]: raw })).getPhrases(), raw).toEqual(
        DEFAULT_PHRASES,
      );
    }
  });

  it("migrates a version-0 value through the parser", () => {
    const storage = memoryStorage({ [PHRASES_KEY]: stored(["  a ", "A", "b"], 0) });
    expect(createPhrasesStore(storage).getPhrases()).toEqual(["a", "b"]);
    expect(JSON.parse(storage.getItem(PHRASES_KEY) ?? "null")).toEqual({
      state: { phrases: ["a", "b"] },
      version: 1,
    });
  });

  it("a newer version gives the defaults, reports memory-only and is never overwritten", () => {
    const newer = stored(["Future phrase"], 2);
    const storage = memoryStorage({ [PHRASES_KEY]: newer });
    const store = createPhrasesStore(storage);
    expect(store.getPhrases()).toEqual(DEFAULT_PHRASES);
    expect(store.persistence()).toBe("memory-only");
    store.add("Something new");
    store.moveUp(1);
    store.remove(0);
    store.restoreDefaults();
    expect(storage.getItem(PHRASES_KEY)).toBe(newer);
  });

  it("keeps the list in memory with a throwing storage and reports memory-only", () => {
    const store = createPhrasesStore(throwingStorage());
    expect(store.getPhrases()).toEqual(DEFAULT_PHRASES);
    expect(store.persistence()).toBe("memory-only");
    store.add("Call Anna");
    expect(store.getPhrases().at(-1)).toBe("Call Anna");
  });

  it("reports memory-only after a write fails, and notifies", () => {
    const backing = memoryStorage();
    let failWrites = false;
    const storage: Storage = {
      ...backing,
      getItem: (key) => backing.getItem(key),
      setItem: (key, value) => {
        if (failWrites) throw new Error("quota");
        backing.setItem(key, value);
      },
    };
    const store = createPhrasesStore(storage);
    store.add("One");
    expect(store.persistence()).toBe("saved");
    let notified = 0;
    store.subscribe(() => notified++);
    failWrites = true;
    store.add("Two");
    expect(store.getPhrases().at(-1)).toBe("Two");
    expect(store.persistence()).toBe("memory-only");
    expect(notified).toBe(1);
  });

  it("reports memory-only with null storage", () => {
    const store = createPhrasesStore(null);
    expect(store.getPhrases()).toEqual(DEFAULT_PHRASES);
    expect(store.persistence()).toBe("memory-only");
    store.restoreDefaults();
    expect(store.getPhrases()).toEqual(DEFAULT_PHRASES);
  });

  it("notifies only when the list object changes", () => {
    const store = createPhrasesStore(memoryStorage());
    let notified = 0;
    const unsubscribe = store.subscribe(() => notified++);
    const before = store.getPhrases();
    store.moveUp(0);
    store.remove(99);
    expect(store.add("yes").ok).toBe(false);
    expect(store.getPhrases()).toBe(before);
    expect(notified).toBe(0);
    store.moveUp(2);
    expect(notified).toBe(1);
    unsubscribe();
    store.remove(0);
    expect(notified).toBe(1);
  });
});
