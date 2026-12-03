import { describe, it, expect } from "vitest";
import { reduce, updateListLength } from "./scan.js";
import type { ScanState } from "./types.js";

const state = (index: number, listLength: number): ScanState => ({ index, listLength });

describe("reduce — next", () => {
  it("advances the index", () => {
    const result = reduce(state(0, 3), { type: "next" });
    expect(result.state.index).toBe(1);
  });

  it("wraps from last index to 0", () => {
    const result = reduce(state(2, 3), { type: "next" });
    expect(result.state.index).toBe(0);
  });

  it("wraps from index listLength-1 to 0", () => {
    const result = reduce(state(9, 10), { type: "next" });
    expect(result.state.index).toBe(0);
  });

  it("returns unchanged state for an empty list without throwing", () => {
    const s = state(0, 0);
    const result = reduce(s, { type: "next" });
    expect(result.state.index).toBe(0);
    expect(result.state.listLength).toBe(0);
  });

  it("does not set chosen or back", () => {
    const result = reduce(state(0, 3), { type: "next" });
    expect(result.chosen).toBeUndefined();
    expect(result.back).toBeUndefined();
  });
});

describe("reduce — choose", () => {
  it("returns chosen equal to current index", () => {
    const result = reduce(state(2, 5), { type: "choose" });
    expect(result.chosen).toBe(2);
  });

  it("does not change the index", () => {
    const result = reduce(state(2, 5), { type: "choose" });
    expect(result.state.index).toBe(2);
  });

  it("works at index 0", () => {
    const result = reduce(state(0, 5), { type: "choose" });
    expect(result.chosen).toBe(0);
  });
});

describe("reduce — back", () => {
  it("sets back to true", () => {
    const result = reduce(state(3, 5), { type: "back" });
    expect(result.back).toBe(true);
  });

  it("resets index to 0", () => {
    const result = reduce(state(3, 5), { type: "back" });
    expect(result.state.index).toBe(0);
  });

  it("does not set chosen", () => {
    const result = reduce(state(3, 5), { type: "back" });
    expect(result.chosen).toBeUndefined();
  });
});

describe("updateListLength", () => {
  it("preserves index when within new length", () => {
    const result = updateListLength(state(2, 5), 10);
    expect(result.index).toBe(2);
    expect(result.listLength).toBe(10);
  });

  it("clamps out-of-bounds index to newLength − 1", () => {
    const result = updateListLength(state(7, 10), 5);
    expect(result.index).toBe(4);
  });

  it("sets index to 0 for an empty list", () => {
    const result = updateListLength(state(3, 10), 0);
    expect(result.index).toBe(0);
    expect(result.listLength).toBe(0);
  });
});
