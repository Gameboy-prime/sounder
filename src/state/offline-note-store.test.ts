import { describe, expect, it } from "vitest";
import { OFFLINE_READY_SEEN_KEY, createOfflineNoteStore } from "./offline-note-store";
import { memoryStorage, throwingStorage } from "./test-helpers";

describe("createOfflineNoteStore", () => {
  it("uses the sounder:v1 key and stores the value 1", () => {
    expect(OFFLINE_READY_SEEN_KEY).toBe("sounder:v1:offline-ready-seen");
    const storage = memoryStorage();
    const store = createOfflineNoteStore(storage);
    expect(store.hasSeen()).toBe(false);
    store.markSeen();
    expect(store.hasSeen()).toBe(true);
    expect(storage.getItem(OFFLINE_READY_SEEN_KEY)).toBe("1");
    expect(createOfflineNoteStore(storage).hasSeen()).toBe(true);
  });

  it("reads a damaged value as not seen", () => {
    for (const value of ["true", "0", "", '{"seen":1}']) {
      expect(
        createOfflineNoteStore(memoryStorage({ [OFFLINE_READY_SEEN_KEY]: value })).hasSeen(),
      ).toBe(false);
    }
  });

  it("falls back to memory when storage throws", () => {
    const store = createOfflineNoteStore(throwingStorage());
    expect(store.hasSeen()).toBe(false);
    expect(() => store.markSeen()).not.toThrow();
    expect(store.hasSeen()).toBe(true);
  });

  it("keeps the flag in memory with null storage", () => {
    const store = createOfflineNoteStore(null);
    expect(store.hasSeen()).toBe(false);
    store.markSeen();
    expect(store.hasSeen()).toBe(true);
    expect(createOfflineNoteStore(null).hasSeen()).toBe(false);
  });
});
