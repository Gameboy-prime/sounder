import { describe, expect, it } from "vitest";
import { createHaptics } from "./haptics";

function recording() {
  const calls: number[] = [];
  return { calls, haptics: createHaptics({ vibrate: (ms) => calls.push(ms) }) };
}

describe("Haptics", () => {
  it("gives a 10 ms pulse when the switch goes down", () => {
    const { calls, haptics } = recording();
    haptics.pressPulse(0);
    expect(calls).toEqual([10]);
  });

  it("gives a 30 ms pulse when a letter is committed", () => {
    const { calls, haptics } = recording();
    haptics.letterPulse(0);
    expect(calls).toEqual([30]);
  });

  it("drops a fourth pulse within one second and allows it once the second has passed", () => {
    const { calls, haptics } = recording();
    haptics.pressPulse(0);
    haptics.letterPulse(200);
    haptics.pressPulse(400);
    haptics.pressPulse(600);
    expect(calls).toEqual([10, 30, 10]);
    haptics.pressPulse(1000);
    expect(calls).toEqual([10, 30, 10, 10]);
  });

  it("pulses again after the alarm stops", () => {
    const { calls, haptics } = recording();
    haptics.setAlarmActive(true);
    haptics.pressPulse(0);
    haptics.setAlarmActive(false);
    haptics.pressPulse(100);
    expect(calls).toEqual([10]);
  });

  it("does nothing on a device without vibration", () => {
    expect(() => createHaptics(null).pressPulse(0)).not.toThrow();
  });
});
