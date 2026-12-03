import { describe, expect, it } from "vitest";
import { resolveReducedMotion, resolveTheme } from "./display-preferences";

const system = { moreContrast: false, light: false, reducedMotion: false };

describe("theme and motion in force", () => {
  it("follows the system on first run: more contrast first, then a light scheme", () => {
    expect(resolveTheme(null, system)).toBe("telegraph");
    expect(resolveTheme(null, { ...system, light: true })).toBe("paper");
    expect(resolveTheme(null, { ...system, light: true, moreContrast: true })).toBe(
      "high-contrast",
    );
  });

  it("uses the operator's choice once made, whatever the system says", () => {
    expect(resolveTheme("telegraph", { ...system, moreContrast: true })).toBe("telegraph");
  });

  it("reduces motion when asked in Settings, or when the system asks and Settings follows it", () => {
    expect(resolveReducedMotion("on", system)).toBe(true);
    expect(resolveReducedMotion("off", { ...system, reducedMotion: true })).toBe(false);
    expect(resolveReducedMotion("system", { ...system, reducedMotion: true })).toBe(true);
  });
});
