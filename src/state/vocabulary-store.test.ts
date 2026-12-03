import { describe, expect, it } from "vitest";
import { memoryStorage, throwingStorage } from "./test-helpers";
import { VOCABULARY_KEY } from "./vocabulary";
import { createVocabularyStore } from "./vocabulary-store";

describe("vocabulary store", () => {
  it("persists under sounder:v1:vocabulary with version 1", () => {
    const storage = memoryStorage();
    const store = createVocabularyStore(storage);
    store.learnFromSpoken("I need water.");
    expect(VOCABULARY_KEY).toBe("sounder:v1:vocabulary");
    const raw = JSON.parse(storage.getItem(VOCABULARY_KEY) ?? "null");
    expect(raw.version).toBe(1);
    expect(raw.state.words).toEqual([
      ["i", 1, 1],
      ["need", 1, 1],
      ["water", 1, 1],
    ]);
    expect(raw.state.pairs).toEqual([
      ["i", "need", 1, 1],
      ["need", "water", 1, 1],
    ]);
  });

  it("a second store reloads the data from the same storage", () => {
    const storage = memoryStorage();
    const first = createVocabularyStore(storage);
    first.learnFromSpoken("Need nurse");
    first.addShorthand("pcd", "please call my daughter");
    const second = createVocabularyStore(storage);
    expect(second.getView().learned).toEqual(
      new Map([
        ["need", 1],
        ["nurse", 1],
      ]),
    );
    expect(second.getView().pairs.get("need")).toEqual(new Map([["nurse", 1]]));
    expect(second.listShorthand()).toEqual([["pcd", "please call my daughter"]]);
  });

  it("migrates a version-0 value through the sanitiser", () => {
    const storage = memoryStorage({
      [VOCABULARY_KEY]: JSON.stringify({
        version: 0,
        state: {
          words: [["water", 2, 3], ["bad tuple"], ["911", 1, 1]],
          pairs: "nope",
          shorthand: [["ty", "thanks"]],
          tick: 3,
        },
      }),
    });
    const store = createVocabularyStore(storage);
    expect(store.getView().learned).toEqual(new Map([["water", 2]]));
    expect(store.getView().pairs.size).toBe(0);
    expect(store.listShorthand()).toEqual([["ty", "thanks"]]);
  });

  it("works in memory when storage is null or throws", () => {
    for (const storage of [null, throwingStorage()]) {
      const store = createVocabularyStore(storage);
      store.learnFromSpoken("Hello there");
      expect(store.getView().learned.get("hello")).toBe(1);
      store.clearLearned();
      expect(store.getView().learned.size).toBe(0);
    }
  });

  it("increments the revision on every change and only then", () => {
    const store = createVocabularyStore(memoryStorage());
    let notified = 0;
    store.subscribe(() => notified++);
    expect(store.getView().revision).toBe(0);
    store.learnFromSpoken("Hi");
    expect(store.getView().revision).toBe(1);
    store.learnFromSpoken("911 ...");
    expect(store.getView().revision).toBe(1);
    store.addShorthand("x1", "bad");
    expect(store.getView().revision).toBe(1);
    store.addShorthand("pcd", "please call");
    expect(store.getView().revision).toBe(2);
    store.removeShorthand("pcd");
    expect(store.getView().revision).toBe(3);
    store.clearLearned();
    expect(store.getView().revision).toBe(4);
    expect(notified).toBe(4);
  });

  it("clearing keeps the operator's shorthand", () => {
    const store = createVocabularyStore(memoryStorage());
    store.addShorthand("PCD", "please call");
    store.learnFromSpoken("Please call");
    store.clearLearned();
    expect(store.getView().learned.size).toBe(0);
    expect(store.getView().operatorShorthand).toEqual([["pcd", "please call"]]);
  });
});
