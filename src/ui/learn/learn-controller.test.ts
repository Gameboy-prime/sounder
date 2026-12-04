import { describe, expect, it } from "vitest";
import { createSession } from "../../compose";
import { LESSONS } from "../../data";
import { buildTargets, encode } from "../../engine";
import { createFakeSpeaker } from "../../speech";
import { createFakeSound } from "../../speech/test-helpers";
import { createLearnProgressStore, createSettingsStore } from "../../state";
import { memoryStorage } from "../../state/test-helpers";
import { createFakeClock, createFakeScheduler, createFakeScreenHub } from "../shared/test-helpers";
import { createLearnController } from "./learn-controller";
import type { LearnOpening } from "./learn-controller-types";

const LENGTHS = new Map(
  LESSONS.map((l) => [
    l.number,
    buildTargets(
      l.letters,
      l.practice.map((p) => p.text),
    ).length,
  ]),
);

/** A dot while keying, and "next" on a list. */
const TAP_MS = 120;
/** A dash while keying. */
const DASH_MS = 720;
/** "Choose" on a list. */
const HOLD_MS = 800;
/** Opens nothing in Learn: it leaves a lesson or a list. */
const LONG_HOLD_MS = 2500;
/** Longer than the letter pause, shorter than the word pause, at the default unit. */
const LETTER_PAUSE_MS = 1100;
/** Longer than the default word pause. */
const WORD_PAUSE_MS = 3000;

function rig(opening: LearnOpening = { kind: "list" }) {
  const hub = createFakeScreenHub();
  const clock = createFakeClock(1000);
  const scheduler = createFakeScheduler();
  const speaker = createFakeSpeaker();
  const sound = createFakeSound();
  const progress = createLearnProgressStore(LENGTHS, memoryStorage());
  const pulses: number[] = [];
  const controller = createLearnController(
    {
      hub,
      clock,
      scheduler,
      sound,
      session: createSession(),
      settings: createSettingsStore(memoryStorage()),
      speaker,
      haptics: { letterPulse: (now) => void pulses.push(now) },
      progress,
      lessons: LESSONS,
      lessonLengths: LENGTHS,
    },
    opening,
  );
  const alarms: number[] = [];
  const leaves: number[] = [];
  controller.onAlarm(() => alarms.push(1));
  controller.onLeave(() => leaves.push(1));
  controller.start();

  /** Lets time pass with the switch up, running each frame the controller asks for. */
  const wait = (ms: number) => {
    const end = clock.now() + ms;
    while (clock.now() < end) {
      clock.set(Math.min(end, clock.now() + 16));
      scheduler.runFrame();
    }
  };
  const press = (ms: number) => {
    const at = clock.now();
    hub.emit({ type: "down", switchId: "primary", source: "keyboard", timestamp: at });
    clock.set(at + ms);
    hub.emit({ type: "up", switchId: "primary", source: "keyboard", timestamp: at + ms });
    wait(120);
  };
  /** Keys each letter of `text` as Morse, then waits for it to commit. */
  const key = (text: string) => {
    for (const letter of encode(text)) {
      for (const element of letter) press(element === "dot" ? TAP_MS : DASH_MS);
      wait(LETTER_PAUSE_MS);
    }
  };
  return {
    controller,
    hub,
    progress,
    speaker,
    sound,
    alarms,
    leaves,
    pulses,
    press,
    key,
    wait,
    tap: () => press(TAP_MS),
    hold: () => press(HOLD_MS),
    longHold: () => press(LONG_HOLD_MS),
    snapshot: () => controller.getSnapshot(),
    highlighted: () => {
      const s = controller.getSnapshot();
      return s.items[s.index]?.label;
    },
  };
}

describe("Learn controller: the lesson list", () => {
  it("opens the list on the first unfinished lesson", () => {
    const r = rig();
    expect(r.highlighted()).toBe("Lesson 1");
  });

  it("a tap moves to the next card and says its letters and what it holds", () => {
    const r = rig();
    r.tap();
    expect(r.highlighted()).toBe("Lesson 2");
    expect(r.snapshot().announcement.text).toMatch(/^Lesson 2: .+\. .+/);
  });

  it("a hold on a lesson plays the chosen cue and opens it on its first target", () => {
    const r = rig();
    r.sound.calls.length = 0;
    r.hold();
    expect(r.sound.calls).toContain("itemChosen");
    expect(r.snapshot().kind).toBe("lesson");
    expect(r.snapshot().keying?.target?.letter).toBe("E");
  });

  it("a hold on First minute opens the Guide", () => {
    const r = rig();
    while (r.highlighted() !== "First minute") r.tap();
    r.hold();
    expect(r.snapshot().kind).toBe("guide");
  });

  it("a long hold on the list leaves Learn", () => {
    const r = rig();
    r.longHold();
    expect(r.leaves).toHaveLength(1);
  });

  it("a hold on Back leaves Learn", () => {
    const r = rig();
    while (r.highlighted() !== "Back") r.tap();
    r.hold();
    expect(r.leaves).toHaveLength(1);
  });
});

describe("Learn controller: keying a lesson", () => {
  it("each element keyed shows on the current letter before it commits", () => {
    const r = rig();
    r.hold(); // Lesson 1
    r.tap();
    expect(r.snapshot().sequence).toEqual(["dot"]);
  });

  it("the right letter moves on to the next target with the letter cue and a pulse", () => {
    const r = rig();
    r.hold();
    r.key("E");
    expect(r.snapshot().keying?.target?.letter).toBe("T");
    expect(r.sound.calls).toContain("letter");
    expect(r.pulses).toHaveLength(1);
  });

  it("a wrong letter keeps the target and says which path to follow", () => {
    const r = rig();
    r.hold(); // Lesson 1
    r.key("T");
    expect(r.snapshot().keying?.target?.letter).toBe("E");
    expect(r.snapshot().keying?.guidance).toBe("That was T. Follow the lit path to E.");
  });

  it("a sequence that is no letter counts as wrong and plays the rejected cue", () => {
    const r = rig();
    r.hold();
    r.sound.calls.length = 0;
    for (let i = 0; i < 7; i++) r.tap();
    r.wait(LETTER_PAUSE_MS);
    expect(r.sound.calls).toContain("rejected");
    expect(r.snapshot().keying?.target?.letter).toBe("E");
  });

  it("a command code other than SOS counts as wrong", () => {
    const r = rig();
    r.hold();
    r.sound.calls.length = 0;
    for (const mark of "..--") r.press(mark === "." ? TAP_MS : DASH_MS); // the Space command
    r.wait(LETTER_PAUSE_MS);
    expect(r.sound.calls).toContain("rejected");
    expect(r.snapshot().keying?.target?.letter).toBe("E");
    expect(r.alarms).toHaveLength(0);
  });

  it("keyed SOS raises the alarm, as in Compose", () => {
    const r = rig();
    r.press(HOLD_MS);
    for (const mark of "...---...") r.press(mark === "." ? TAP_MS : DASH_MS);
    r.wait(LETTER_PAUSE_MS);
    expect(r.alarms).toHaveLength(1);
  });

  it("a word pause after a letter neither helps nor counts against the lesson", () => {
    const r = rig();
    r.hold();
    r.key("E");
    r.wait(WORD_PAUSE_MS);
    expect(r.snapshot().keying?.target?.letter).toBe("T");
    expect(r.snapshot().keying?.guidance).toBeNull();
  });

  it("a long hold saves the place, and the lesson resumes there", () => {
    const r = rig();
    r.press(HOLD_MS);
    r.key("ET");
    r.press(LONG_HOLD_MS);
    expect(r.snapshot().kind).toBe("list");
    expect(r.progress.get().inProgress).toEqual({ lesson: 1, position: 2 });
    r.press(HOLD_MS);
    expect(r.snapshot().keying?.target?.letter).toBe("T");
  });

  it("finishing a lesson returns to the list with its card stamped and highlighted", () => {
    const r = rig();
    r.press(HOLD_MS);
    r.key("ETTEEET");
    const s = r.snapshot();
    expect(s.kind).toBe("list");
    expect(s.items[s.index]).toMatchObject({ label: "Lesson 1", stamped: true });
    expect(s.announcement.text).toBe("Lesson 1 done");
    expect(r.pulses.length).toBeGreaterThan(0);
  });

  it("when the alarm takes the switch, the half-keyed letter is dropped", () => {
    const r = rig();
    r.hold();
    r.tap();
    expect(r.snapshot().sequence).toEqual(["dot"]);
    r.hub.interrupt();
    expect(r.snapshot().sequence).toEqual([]);
  });
});

describe("Learn controller: the Guide", () => {
  it("the Guide from the welcome choices ends by speaking Hi, and Close returns to Compose", () => {
    const r = rig({ kind: "guide", from: "welcome" });
    r.press(TAP_MS);
    r.press(DASH_MS);
    r.key("ETHI");
    expect(r.speaker.spoken).toEqual(["Hi"]);
    expect(r.snapshot().title).toBe("You said Hi.");
    r.press(LONG_HOLD_MS);
    expect(r.leaves).toHaveLength(1);
  });

  it("at the end of the Guide, Lessons shows the lesson list", () => {
    const r = rig({ kind: "guide", from: "welcome" });
    r.press(TAP_MS);
    r.press(DASH_MS);
    r.key("ETHI");
    r.tap();
    expect(r.highlighted()).toBe("Lessons");
    r.hold();
    expect(r.snapshot().kind).toBe("list");
    expect(r.leaves).toHaveLength(0);
  });

  it("at the end of the Guide, Start talking leaves for Compose", () => {
    const r = rig({ kind: "guide", from: "list" });
    r.press(TAP_MS);
    r.press(DASH_MS);
    r.key("ETHI");
    r.hold();
    expect(r.leaves).toHaveLength(1);
  });

  it("a long hold in a Guide opened from the list goes back to the list", () => {
    const r = rig({ kind: "guide", from: "list" });
    r.longHold();
    expect(r.snapshot().kind).toBe("list");
    expect(r.leaves).toHaveLength(0);
  });
});
