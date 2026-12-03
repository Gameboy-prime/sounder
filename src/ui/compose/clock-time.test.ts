import { describe, expect, it } from "vitest";
import { formatClockTime } from "./clock-time";

/** Local-time epoch, so the tests do not depend on the machine's time zone. */
const local = (h: number, m: number, d = 3) => new Date(2026, 11, d, h, m, 30).getTime();

describe("formatClockTime", () => {
  it("pads single-digit hours and minutes", () => {
    expect(formatClockTime(local(7, 5))).toBe("07:05");
  });

  it("uses a 24-hour clock", () => {
    expect(formatClockTime(local(21, 41))).toBe("21:41");
  });

  it("rolls over at midnight", () => {
    expect(formatClockTime(local(23, 59))).toBe("23:59");
    expect(formatClockTime(local(0, 0, 4))).toBe("00:00");
  });

  it("ignores seconds", () => {
    expect(formatClockTime(local(12, 0))).toBe(formatClockTime(local(12, 0) + 29_000));
  });
});
