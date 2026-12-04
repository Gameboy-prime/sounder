import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { ALL_DONE, HINT_IDS, HINT_KEY, NONE_DONE, createHintStore } from "./hint-store";
import type { HintRecord } from "./hint-store";
import { memoryStorage, throwingStorage } from "./test-helpers";

const RUNS = { numRuns: 200 };

const recordArb: fc.Arbitrary<HintRecord> = fc
  .tuple(fc.boolean(), fc.boolean(), fc.boolean(), fc.boolean())
  .map(([letter, word, suggestions, phrases]) => ({ letter, word, suggestions, phrases }));

const isValidRecord = (value: HintRecord): boolean =>
  HINT_IDS.every((id) => typeof value[id] === "boolean") &&
  Object.keys(value).length === HINT_IDS.length;

/** Anything a stored value might be: JSON of any shape, any version, or text that is not JSON. */
const anyStoredText = fc.oneof(
  fc.jsonValue().map((value) => JSON.stringify(value)),
  fc.string(),
  fc
    .tuple(fc.integer({ min: -5, max: 1 }), fc.jsonValue())
    .map(([version, done]) => JSON.stringify({ version, done })),
  fc
    .array(fc.oneof(fc.constantFrom(...HINT_IDS), fc.string(), fc.integer()), { maxLength: 8 })
    .map((done) => JSON.stringify({ version: 1, done })),
);

describe("Hint store properties", () => {
  it("Feature: first-impressions, Property 6: a valid record is read back as it was written", () => {
    fc.assert(
      fc.property(recordArb, (record) => {
        const storage = memoryStorage();
        const first = createHintStore(storage);
        first.markDone(...HINT_IDS.filter((id) => record[id]));
        first.startOver();
        first.markDone(...HINT_IDS.filter((id) => record[id]));
        expect(createHintStore(storage).get()).toEqual(record);
      }),
      RUNS,
    );
  });

  it("Feature: first-impressions, Property 7: any earlier or damaged value migrates to a valid record", () => {
    fc.assert(
      fc.property(anyStoredText, (text) => {
        const store = createHintStore(memoryStorage({ [HINT_KEY]: text }));
        const record = store.get();
        expect(isValidRecord(record)).toBe(true);
      }),
      RUNS,
    );
  });

  it("Feature: first-impressions, Property 8: newer hint data is never overwritten", () => {
    const newer = fc
      .tuple(fc.integer({ min: 2, max: 1000 }), fc.jsonValue())
      .map(([version, done]) => JSON.stringify({ version, done }));
    fc.assert(
      fc.property(newer, recordArb, (text, record) => {
        const storage = memoryStorage({ [HINT_KEY]: text });
        const store = createHintStore(storage);
        store.markDone(...HINT_IDS.filter((id) => record[id]));
        store.startOver();
        store.clear();
        expect(storage.getItem(HINT_KEY)).toBe(text);
        expect(store.persistence()).toBe("memory-only");
      }),
      RUNS,
    );
  });
});

describe("Hint store", () => {
  it("reads every hint as done when nothing is stored, so a returning operator is never taught again", () => {
    expect(createHintStore(memoryStorage()).get()).toEqual(ALL_DONE);
  });

  it("starts over with every hint to show, and markDone keeps the rest", () => {
    const store = createHintStore(memoryStorage());
    store.startOver();
    expect(store.get()).toEqual(NONE_DONE);
    store.markDone("letter");
    expect(store.get()).toEqual({ ...NONE_DONE, letter: true });
  });

  it("is stored under the sounder:v1 namespace with a version", () => {
    const storage = memoryStorage();
    createHintStore(storage).startOver();
    expect(HINT_KEY).toBe("sounder:v1:hints");
    expect(JSON.parse(storage.getItem(HINT_KEY) ?? "null")).toEqual({ version: 1, done: [] });
  });

  it("clear forgets the record, which reads as every hint done", () => {
    const store = createHintStore(memoryStorage());
    store.startOver();
    store.clear();
    expect(store.get()).toEqual(ALL_DONE);
  });

  it("keeps working in memory when storage fails, and says so", () => {
    const store = createHintStore(throwingStorage());
    store.startOver();
    store.markDone("word");
    expect(store.get()).toEqual({ ...NONE_DONE, word: true });
    expect(store.persistence()).toBe("memory-only");
  });
});
