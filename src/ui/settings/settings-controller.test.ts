import { describe, expect, it } from "vitest";
import { createSession } from "../../compose";
import type { EventTarget_ } from "../../input";
import { createFakeSpeaker } from "../../speech";
import { createFakeSound } from "../../speech/test-helpers";
import { createSettingsStore, timingConfigOf } from "../../state";
import { memoryStorage } from "../../state/test-helpers";
import { createFakeClock, createFakeScheduler } from "../compose/test-helpers";
import { createFakeScreenHub } from "../phrases/test-helpers";
import { createSettingsController } from "./settings-controller";

/** A window stand-in that the test can send raw keys to. */
function fakeKeys() {
  const listeners = new Map<string, Set<(event: unknown) => void>>();
  const target: EventTarget_ = {
    addEventListener: (type, listener) => {
      const set = listeners.get(type) ?? new Set();
      set.add(listener);
      listeners.set(type, set);
    },
    removeEventListener: (type, listener) => void listeners.get(type)?.delete(listener),
  };
  const send = (type: string, code: string) => {
    for (const listener of [...(listeners.get(type) ?? [])]) listener({ code });
  };
  return { target, send, listening: () => (listeners.get("keydown")?.size ?? 0) > 0 };
}

function rig() {
  const hub = createFakeScreenHub();
  const clock = createFakeClock(1000);
  const sound = createFakeSound();
  const speaker = createFakeSpeaker();
  const settings = createSettingsStore(memoryStorage());
  const session = createSession({
    message: "",
    log: [{ text: "Hello", timestamp: 0, spokenAt: 0 }],
    tape: [],
  });
  // Settings reach the session as the App's applier would.
  settings.subscribe((s) => session.setTimingConfig(timingConfigOf(s.timing)));
  const keys = fakeKeys();
  const enabled: string[][] = [];
  const data: string[] = [];
  const controller = createSettingsController({
    hub,
    switches: { setEnabledSources: (sources) => void enabled.push([...sources]) },
    keys: keys.target,
    clock,
    scheduler: createFakeScheduler(),
    speaker,
    sound,
    settings,
    session,
    vibrationSupported: true,
    systemTheme: () => "telegraph",
    data: {
      "clear-log": () => void data.push("clear-log"),
      "clear-learned": () => void data.push("clear-learned"),
      "reset-all": () => void data.push("reset-all"),
    },
  });
  controller.start();
  const press = (ms: number) => {
    const at = clock.now();
    hub.emit({ type: "down", switchId: "primary", source: "keyboard", timestamp: at });
    clock.set(at + ms);
    hub.emit({ type: "up", switchId: "primary", source: "keyboard", timestamp: at + ms });
    clock.set(at + ms + 300);
  };
  return {
    controller,
    settings,
    session,
    speaker,
    sound,
    keys,
    clock,
    enabled,
    data,
    tap: () => press(150),
    hold: () => press(800),
    longHold: () => press(2500),
    press,
    highlighted: () => {
      const s = controller.getSnapshot();
      return s.items[s.index]?.label;
    },
  };
}

describe("Settings_Controller", () => {
  it("while a number is stepped, presses are still read with the timing from when it opened", () => {
    const r = rig();
    r.tap(); // Timing
    r.hold();
    r.hold(); // Unit editor
    for (let i = 0; i < 15; i++) r.tap(); // 20 wpm pending, not applied
    expect(r.controller.getSnapshot().editor?.value).toBe("20 wpm · 60 ms");
    expect(r.session.effective("keyboard").unitMs).toBe(240);
    // A 150 ms press is still a tap at the old timing, so it steps (and wraps) rather than confirming.
    r.tap();
    expect(r.controller.getSnapshot().editor?.value).toBe("1 wpm · 1200 ms");
  });

  it("after a unit change, the Timing_Check reads presses with the new timing", () => {
    const r = rig();
    r.tap();
    r.hold();
    r.hold();
    r.tap(); // 6 wpm, 200 ms
    r.hold();
    expect(r.controller.getSnapshot().view.kind).toBe("timing-check");
    expect(r.session.effective("keyboard").unitMs).toBe(200);
    r.longHold(); // Undo
    expect(r.settings.getSettings().timing.unitMs).toBe(240);
  });

  it("Test voice speaks the sample sentence and leaves the log alone", () => {
    const r = rig();
    r.tap();
    r.tap(); // Voice
    r.hold();
    for (let i = 0; i < 3; i++) r.tap(); // Test voice
    r.hold();
    expect(r.speaker.spoken).toEqual(["This is how I sound."]);
    expect(r.session.getComposer().log).toHaveLength(1);
  });

  it("highlighting a sound option plays a sample of it", () => {
    const r = rig();
    for (let i = 0; i < 3; i++) r.tap(); // Sound
    r.hold();
    r.hold(); // Sound options, Tone highlighted
    r.tap();
    expect(r.sound.calls).toContain("sample:sounder");
  });

  it("clears the log only after the confirm item is chosen", () => {
    const r = rig();
    for (let i = 0; i < 5; i++) r.tap(); // Data
    r.hold();
    r.hold(); // Clear conversation log: Cancel highlighted
    r.hold();
    expect(r.data).toEqual([]);
    r.hold();
    r.tap();
    r.hold();
    expect(r.data).toEqual(["clear-log"]);
  });

  it("reads raw keys only during Key_Capture, and a new key needs a hold on it to be kept", () => {
    const r = rig();
    r.hold(); // Input
    expect(r.keys.listening()).toBe(false);
    for (let i = 0; i < 4; i++) r.tap(); // Switch key
    r.hold();
    expect(r.keys.listening()).toBe(true);
    r.keys.send("keydown", "KeyK");
    r.keys.send("keyup", "KeyK");
    expect(r.controller.getSnapshot().view.kind).toBe("switch-check");
    r.keys.send("keydown", "KeyK");
    r.clock.set(r.clock.now() + 800);
    r.keys.send("keyup", "KeyK");
    expect(r.settings.getSettings().keyboardKeys.primary).toBe("KeyK");
    expect(r.keys.listening()).toBe(false);
  });

  it("a long hold during a Switch_Check cancels it and restores the sources", () => {
    const r = rig();
    r.hold(); // Input
    r.tap(); // Screen key
    r.hold();
    expect(r.controller.getSnapshot().view.kind).toBe("switch-check");
    r.longHold();
    expect(r.settings.getSettings().enabledSources).toEqual(["keyboard", "pointer", "gamepad"]);
    expect(r.enabled.at(-1)).toEqual(["keyboard", "pointer", "gamepad"]);
  });
});
