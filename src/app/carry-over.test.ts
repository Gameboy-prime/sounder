import { describe, expect, it } from "vitest";
import type { ComposerState } from "../compose";
import { memoryStorage, throwingStorage } from "../state/test-helpers";
import {
  CARRY_OVER_KEY,
  decodeCarryOver,
  encodeCarryOver,
  saveCarryOver,
  takeCarryOver,
} from "./carry-over";

const state: ComposerState = {
  message: "I need ",
  log: [
    { text: "Hello", timestamp: 1200, spokenAt: 1_760_000_000_000 },
    { text: "Thank you", timestamp: 5400, spokenAt: 1_760_000_004_000 },
  ],
  tape: [],
};

describe("carry-over", () => {
  it("uses the sounder:v1 key", () => {
    expect(CARRY_OVER_KEY).toBe("sounder:v1:carry-over");
  });

  it("saves, then takes once and deletes the key", () => {
    const storage = memoryStorage();
    saveCarryOver(storage, state);
    expect(JSON.parse(storage.getItem(CARRY_OVER_KEY) ?? "null")).toMatchObject({
      v: 1,
      message: "I need ",
    });
    const taken = takeCarryOver(storage);
    expect(taken?.message).toBe("I need ");
    expect(taken?.log.map((entry) => entry.text)).toEqual(["Hello", "Thank you"]);
    expect(taken?.log.map((entry) => entry.timestamp)).toEqual([-2, -1]);
    expect(taken?.tape).toEqual([]);
    expect(storage.getItem(CARRY_OVER_KEY)).toBeNull();
    expect(takeCarryOver(storage)).toBeUndefined();
  });

  it("deletes a damaged value and starts empty", () => {
    const storage = memoryStorage({ [CARRY_OVER_KEY]: "{not json" });
    expect(takeCarryOver(storage)).toBeUndefined();
    expect(storage.getItem(CARRY_OVER_KEY)).toBeNull();
  });

  it("never throws with throwing storage, on save or on take", () => {
    expect(() => saveCarryOver(throwingStorage(), state)).not.toThrow();
    expect(takeCarryOver(throwingStorage())).toBeUndefined();
    expect(() => saveCarryOver(null, state)).not.toThrow();
    expect(takeCarryOver(null)).toBeUndefined();
  });

  it("decodes an unknown version to null", () => {
    const encoded = JSON.parse(encodeCarryOver(state)) as Record<string, unknown>;
    expect(decodeCarryOver(JSON.stringify({ ...encoded, v: 2 }))).toBeNull();
    expect(decodeCarryOver(JSON.stringify({ ...encoded, v: "1" }))).toBeNull();
  });

  it("does not carry the tape", () => {
    const withTape = {
      ...state,
      tape: [{ marks: ".-", letter: "A", rejected: false }],
    } as unknown as ComposerState;
    expect(JSON.parse(encodeCarryOver(withTape))).not.toHaveProperty("tape");
  });
});
