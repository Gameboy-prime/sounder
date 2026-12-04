import { describe, expect, it } from "vitest";
import { screenLabel } from "./screen-label";

describe("the screen label rule", () => {
  it("shows the context when it adds something the title does not say", () => {
    expect(screenLabel("Timing", "Settings")).toBe("Settings");
    expect(screenLabel("First minute · Step 2 of 5", "Learn")).toBe("Learn");
    expect(screenLabel("Choose how to begin", "Using: Keyboard")).toBe("Using: Keyboard");
  });

  it("shows nothing on a top-level screen", () => {
    expect(screenLabel("Settings", null)).toBeNull();
    expect(screenLabel("About", undefined)).toBeNull();
    expect(screenLabel("How Sounder works", "")).toBeNull();
  });

  it("is never the title again, whatever the case or the spaces", () => {
    expect(screenLabel("Settings", "Settings")).toBeNull();
    expect(screenLabel("Settings", "SETTINGS")).toBeNull();
    expect(screenLabel("Learn", " learn ")).toBeNull();
  });
});
