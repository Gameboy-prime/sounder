import { describe, expect, it } from "vitest";
import { createSession } from "../../compose";
import type { EventTarget_ } from "../../input";
import { createFakeSpeaker } from "../../speech";
import { createFakeSound } from "../../speech/test-helpers";
import { createSettingsStore, timingConfigOf } from "../../state";
import { memoryStorage } from "../../state/test-helpers";
import { createFakeClock, createFakeScheduler, createFakeScreenHub } from "../shared/test-helpers";
import { createSettingsController } from "./settings-controller";

/** "Next" on a list, at the default timing. */
const TAP_MS = 150;
/** "Choose" on a list. */
const HOLD_MS = 800;
/** "Back", or leave the screen from the group list. */
const LONG_HOLD_MS = 2500;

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
    tap: () => press(TAP_MS),
    hold: () => press(HOLD_MS),
    longHold: () => press(LONG_HOLD_MS),
    press,
    highlighted: () => {
      const s = controller.getSnapshot();
      return s.items[s.index]?.label;
    },
  };
}

describe("Settings controller", () => {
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

  it("after a unit change, the timing check reads presses with the new timing", () => {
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

  it("reads raw keys only during key capture, and a new key needs a hold on it to be kept", () => {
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

  it("a long hold during a switch check cancels it and restores the sources", () => {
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

describe("Settings controller: the switch check", () => {
  it("turning a source off is kept by a hold from a switch that stays on", () => {
    const r = rig();
    r.hold(); // Input
    r.tap(); // Screen key
    r.hold();
    // While the check is shown, every source stays on so the operator cannot lose the switch.
    expect(r.enabled.at(-1)).toEqual(["keyboard", "pointer", "gamepad"]);
    r.hold();
    expect(r.settings.getSettings().enabledSources).toEqual(["keyboard", "gamepad"]);
    expect(r.controller.getSnapshot().announcement.text).toContain("Change kept.");
    expect(r.enabled.at(-1)).toEqual(["keyboard", "gamepad"]);
  });

  it("two switches are kept only after a tap on the dot key and a hold on the dash key", () => {
    const r = rig();
    const keys = r.settings.getSettings().keyboardKeys;
    r.hold(); // Input
    for (let i = 0; i < 3; i++) r.tap(); // Keying
    r.hold();
    r.tap(); // Two switches
    r.hold();
    expect(r.controller.getSnapshot().view.kind).toBe("switch-check");
    expect(r.keys.listening()).toBe(true);
    r.keys.send("keydown", keys.dot);
    r.clock.set(r.clock.now() + 150);
    r.keys.send("keyup", keys.dot);
    expect(r.settings.getSettings().keyingMode).toBe("one-switch");
    r.keys.send("keydown", keys.dash);
    r.clock.set(r.clock.now() + 800);
    r.keys.send("keyup", keys.dash);
    expect(r.settings.getSettings().keyingMode).toBe("two-switch");
    expect(r.sound.calls).toContain("itemChosen");
    expect(r.keys.listening()).toBe(false);
  });

  it("a raw key press gives the same sidetone and click as the switch", () => {
    const r = rig();
    r.hold(); // Input
    for (let i = 0; i < 4; i++) r.tap(); // Switch key
    r.hold();
    r.sound.calls.length = 0;
    r.keys.send("keydown", "KeyK");
    expect(r.controller.getSnapshot().pressStartedAt).toBe(r.clock.now());
    r.keys.send("keyup", "KeyK");
    expect(r.sound.calls.slice(0, 5)).toEqual([
      "ensureRunning",
      "startSidetone",
      "sounderDown",
      "stopSidetone",
      "sounderUp",
    ]);
  });

  it("leaving the screen during a source check puts the stored sources back", () => {
    const r = rig();
    r.hold(); // Input
    r.tap(); // Screen key
    r.hold();
    r.controller.stop();
    expect(r.enabled.at(-1)).toEqual(["keyboard", "pointer", "gamepad"]);
    expect(r.settings.getSettings().enabledSources).toEqual(["keyboard", "pointer", "gamepad"]);
  });
});

describe("Settings controller: timing", () => {
  it("Reset learned timing starts learning again, and Undo in the timing check puts it back", () => {
    const r = rig();
    const before = r.session.timing("keyboard").adaptive;
    r.tap(); // Timing
    r.hold();
    for (let i = 0; i < 6; i++) r.tap(); // Reset learned timing
    r.hold();
    expect(r.controller.getSnapshot().view.kind).toBe("timing-check");
    expect(r.session.timing("keyboard").adaptive).not.toBe(before);
    r.longHold(); // Undo
    expect(r.session.timing("keyboard").adaptive).toBe(before);
  });
});

describe("Settings controller: each kind of effect", () => {
  it("choosing an option stores it and says so", () => {
    const r = rig();
    for (let i = 0; i < 3; i++) r.tap(); // Sound
    r.hold();
    r.hold(); // Sound options, Tone highlighted
    r.tap(); // Sounder
    r.hold();
    expect(r.settings.getSettings().soundMode).toBe("sounder");
    expect(r.controller.getSnapshot().announcement.text).toMatch(/^Sound: Sounder\./);
  });

  it("choosing a row that cannot be used plays the rejected cue and says why, with no chosen cue", () => {
    const r = rig();
    r.hold(); // Input; Keyboard is the switch in use
    r.sound.calls.length = 0;
    r.hold();
    expect(r.sound.calls).toContain("rejected");
    expect(r.sound.calls).not.toContain("itemChosen");
    expect(r.settings.getSettings().enabledSources).toContain("keyboard");
    expect(r.controller.getSnapshot().announcement.text).not.toBe("");
  });

  it("Reset everything asks first with Cancel highlighted, and runs only on confirm", () => {
    const r = rig();
    for (let i = 0; i < 5; i++) r.tap(); // Data
    r.hold();
    r.tap();
    r.tap(); // Reset everything
    r.hold();
    expect(r.highlighted()).toBe("Cancel");
    r.hold(); // Cancel
    expect(r.data).toEqual([]);
    r.hold();
    r.tap();
    r.hold(); // Confirm
    expect(r.data).toEqual(["reset-all"]);
  });

  it("a long hold in the group list leaves for Compose", () => {
    const r = rig();
    let leaves = 0;
    r.controller.onLeave(() => leaves++);
    r.longHold();
    expect(leaves).toBe(1);
  });
});
