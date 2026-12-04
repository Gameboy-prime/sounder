import { describe, expect, it } from "vitest";
import { firstFittingStep } from "./fit-step";
import type { FitStep } from "./fit-step";

describe("fitting text to its box", () => {
  it("keeps the normal size when the text fits", () => {
    expect(firstFittingStep(() => true)).toBe("large");
  });

  it("steps down one size when only the smaller size fits", () => {
    expect(firstFittingStep((step) => step === "medium")).toBe("medium");
  });

  it("stays at the smaller size when nothing fits, so the box scrolls to the newest lines", () => {
    expect(firstFittingStep(() => false)).toBe("medium");
  });

  it("asks about the largest size first and stops at the first that fits", () => {
    const asked: FitStep[] = [];
    firstFittingStep((step) => {
      asked.push(step);
      return true;
    });
    expect(asked).toEqual(["large"]);
  });
});
