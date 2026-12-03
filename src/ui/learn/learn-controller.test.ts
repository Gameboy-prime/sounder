import { describe, expect, it } from "vitest";
import { createSession } from "../../compose";
import { LESSONS } from "../../data";
import { buildTargets } from "../../engine";
import { createFakeSpeaker } from "../../speech";
import { createFakeSound } from "../../speech/test-helpers";
import { createLearnProgressStore, createSettingsStore } from "../../state";
import { memoryStorage } from "../../state/test-helpers";
import { createFakeClock, createFakeScheduler } from "../compose/test-helpers";
import type { FakeScheduler } from "../compose/test-helpers";
import { createFakeScreenHub } from "../phrases/test-helpers";
import { createLearnController } from "./learn-controller";
import type { LearnOpening } from "./learn-controller";

const LENGTHS = new Map(
  LESSONS.map((l) => [
    l.number,
    buildTargets(
      l.letters,
      l.practice.map((p) => p.text),
    ).length,
  ]),
);

const MORSE: Readonly<Record<string, string>> = {
  E: ".",
  T: "-",
  S: "...",
  O: "---",
  H: "....",
  I: "..",
};

function rig(opening: LearnOpening = { kind: "list" }) {
  const hub = createFakeScreenHub();
  const clock = createFakeClock(1000);
  const scheduler: FakeScheduler = createFakeScheduler();
  const speaker = createFakeSpeaker();
  const progress = createLearnProgressStore(LENGTHS, memoryStorage());
  const pulses: number[] = [];
  const controller = createLearnController(
    {
      hub,
      clock,
      scheduler,
      sound: createFakeSound(),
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
  const key = (letters: string) => {
    for (const letter of letters) {
      for (const mark of MORSE[letter] ?? "") press(mark === "." ? 120 : 720);
      wait(1100);
    }
  };
  return {
    controller,
    progress,
    speaker,
    alarms,
    leaves,
    pulses,
    press,
    key,
    wait,
    snapshot: () => controller.getSnapshot(),
  };
}

describe("Learn_Controller", () => {
  it("opens the list on the first unfinished lesson", () => {
    const r = rig();
    const s = r.snapshot();
    expect(s.items[s.index]?.label).toBe("Lesson 1");
  });

  it("a wrong letter keeps the target and says which path to follow", () => {
    const r = rig();
    r.press(800); // Lesson 1
    r.key("T");
    expect(r.snapshot().keying?.target?.letter).toBe("E");
    expect(r.snapshot().keying?.guidance).toBe("That was T. Follow the lit path to E.");
  });

  it("keyed SOS raises the Alarm, as in Compose", () => {
    const r = rig();
    r.press(800);
    for (const mark of "...---...") r.press(mark === "." ? 120 : 720);
    r.wait(1100);
    expect(r.alarms).toHaveLength(1);
  });

  it("a long hold saves the place, and the lesson resumes there", () => {
    const r = rig();
    r.press(800);
    r.key("ET");
    r.press(2500);
    expect(r.snapshot().kind).toBe("list");
    expect(r.progress.get().inProgress).toEqual({ lesson: 1, position: 2 });
    r.press(800);
    expect(r.snapshot().keying?.target?.letter).toBe("T");
  });

  it("finishing a lesson returns to the list with its card stamped and highlighted", () => {
    const r = rig();
    r.press(800);
    r.key("ETTEEET");
    const s = r.snapshot();
    expect(s.kind).toBe("list");
    expect(s.items[s.index]).toMatchObject({ label: "Lesson 1", stamped: true });
    expect(s.announcement.text).toBe("Lesson 1 done");
    expect(r.pulses.length).toBeGreaterThan(0);
  });

  it("the Guide from Welcome_Choices ends by speaking Hi, and Close returns to Compose", () => {
    const r = rig({ kind: "guide", from: "welcome" });
    r.press(120);
    r.press(720);
    r.key("ETHI");
    expect(r.speaker.spoken).toEqual(["Hi"]);
    expect(r.snapshot().title).toBe("You said Hi.");
    r.press(2500);
    expect(r.leaves).toHaveLength(1);
  });
});
