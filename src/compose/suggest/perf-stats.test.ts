import { describe, expect, it } from "vitest";
import { percentile, summarise } from "./perf-stats";

describe("percentile", () => {
  it("throws on an empty array", () => {
    expect(() => percentile([], 0.5)).toThrow(RangeError);
  });

  it("throws on p outside [0, 1]", () => {
    expect(() => percentile([1, 2, 3], -0.1)).toThrow(RangeError);
    expect(() => percentile([1, 2, 3], 1.1)).toThrow(RangeError);
    expect(() => percentile([1, 2, 3], Number.NaN)).toThrow(RangeError);
  });

  it("gives the nearest-rank median and 99th percentile of a known array", () => {
    // 1..100 shuffled: sorted index floor(100 × 0.5) = 50 holds 51; floor(100 × 0.99) = 99 holds 100.
    const values = Array.from({ length: 100 }, (_, i) => ((i * 37) % 100) + 1);
    expect(percentile(values, 0.5)).toBe(51);
    expect(percentile(values, 0.99)).toBe(100);
    expect(percentile(values, 0)).toBe(1);
    expect(percentile(values, 1)).toBe(100);
  });

  it("does not sort the input in place", () => {
    const values = [3, 1, 2];
    percentile(values, 0.5);
    expect(values).toEqual([3, 1, 2]);
  });
});

describe("summarise", () => {
  it("counts the input and reports the median and p99", () => {
    expect(summarise([5, 1, 4, 2, 3])).toEqual({ count: 5, median: 3, p99: 5 });
  });
});
