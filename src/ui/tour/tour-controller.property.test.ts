import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { createSession } from "../../compose";
import { createSettingsStore } from "../../state";
import { memoryStorage } from "../../state/test-helpers";
import { createPressRig } from "../shared/test-helpers";
import type { PressRig } from "../shared/test-helpers";
import { ILLUSTRATIONS } from "./illustrations";
import { createTourController } from "./tour-controller";
import type { TourController } from "./tour-controller";
import type { TourExit, TourMode } from "./tour-nav";

interface Started {
  rig: PressRig;
  controller: TourController;
  exits: TourExit[];
}

function startTour(mode: TourMode, reducedMotion = false, card?: number): Started {
  const rig = createPressRig();
  const session = createSession();
  const controller = createTourController(
    {
      hub: rig.hub,
      clock: rig.clock,
      scheduler: rig.scheduler,
      sound: rig.sound,
      session,
      settings: createSettingsStore(memoryStorage()),
      reducedMotion: () => reducedMotion,
    },
    card === undefined ? { mode } : { mode, card },
  );
  const exits: TourExit[] = [];
  controller.onExit((exit) => exits.push(exit));
  controller.start();
  return { rig, controller, exits };
}

/** Durations that read as a tap, a hold and a long hold on the default keyboard timing. */
const TAP = 120;
const HOLD = 720;
const LONG_HOLD = 2200;

const gestureMs = fc.constantFrom(TAP, HOLD, LONG_HOLD);
const modes = fc.constantFrom<TourMode>("first-run", "replay");
const longestPlay = Math.max(...ILLUSTRATIONS.map((i) => i.timeline.playMs));

describe("Tour controller properties", () => {
  it("Feature: first-impressions, Property 11: an idle tour holds no frame", () => {
    fc.assert(
      fc.property(modes, fc.array(gestureMs, { maxLength: 8 }), (mode, presses) => {
        const { rig } = startTour(mode);
        for (const ms of presses) rig.press(ms);
        // Let the current illustration reach its complete frame, then check nothing is left.
        let guard = 0;
        while (rig.scheduler.pending > 0 && guard++ < 200) {
          rig.clock.set(rig.clock.now() + 100);
          rig.scheduler.runFrame();
        }
        expect(rig.scheduler.pending).toBe(0);
        const requested = rig.scheduler.requested;
        rig.clock.set(rig.clock.now() + longestPlay * 2);
        rig.scheduler.runFrame();
        expect(rig.scheduler.requested).toBe(requested);
      }),
      { numRuns: 100 },
    );
  });

  it("Feature: first-impressions, Property 11: under reduced motion no frame is asked for between presses", () => {
    fc.assert(
      fc.property(modes, fc.array(gestureMs, { maxLength: 8 }), (mode, presses) => {
        const { rig } = startTour(mode, true);
        for (const ms of presses) rig.press(ms);
        expect(rig.scheduler.pending).toBe(0);
      }),
      { numRuns: 100 },
    );
  });

  it("Feature: first-impressions, Property 12: every press publishes feedback before the handler returns", () => {
    fc.assert(
      fc.property(modes, fc.integer({ min: 0, max: 50_000 }), (mode, startMs) => {
        const rig = createPressRig(startMs);
        const controller = createTourController(
          {
            hub: rig.hub,
            clock: rig.clock,
            scheduler: rig.scheduler,
            sound: rig.sound,
            session: createSession(),
            settings: createSettingsStore(memoryStorage()),
            reducedMotion: () => false,
          },
          { mode },
        );
        controller.start();
        const seen: (number | null)[] = [];
        controller.subscribe(() => seen.push(controller.getSnapshot().pressStartedAt));
        rig.down();
        expect(seen).toContain(startMs);
        expect(rig.sound.calls).toContain("startSidetone");
      }),
      { numRuns: 100 },
    );
  });
});

describe("Tour controller", () => {
  it("opens on card 1 and says its headline", () => {
    const { controller } = startTour("first-run");
    const snapshot = controller.getSnapshot();
    expect(snapshot.card).toBe(0);
    expect(snapshot.announcement.text).toContain("How Sounder works");
    expect(snapshot.announcement.text).toContain("One button. A whole voice.");
  });

  it("a tap shows the next card and says it once", () => {
    const { rig, controller } = startTour("first-run");
    const before = controller.getSnapshot().announcement.id;
    rig.press(TAP);
    const snapshot = controller.getSnapshot();
    expect(snapshot.card).toBe(1);
    expect(snapshot.announcement.id).toBe(before + 1);
    expect(snapshot.announcement.text).toMatch(/^2 of 4\./);
  });

  it("a hold on the first card leaves for the choices", () => {
    const { rig, exits } = startTour("first-run");
    rig.press(HOLD);
    expect(exits).toEqual([{ type: "choices" }]);
  });

  it("a long hold goes back one card, and from the first card back to Welcome", () => {
    const { rig, controller, exits } = startTour("first-run");
    rig.press(TAP);
    rig.press(LONG_HOLD);
    expect(controller.getSnapshot().card).toBe(0);
    rig.press(LONG_HOLD);
    expect(exits).toEqual([{ type: "welcome" }]);
  });

  it("a tap on the last card leaves, and nothing advances on its own", () => {
    const { rig, controller, exits } = startTour("first-run");
    rig.clock.set(rig.clock.now() + 60_000);
    rig.scheduler.runFrame();
    expect(controller.getSnapshot().card).toBe(0);
    rig.press(TAP);
    rig.press(TAP);
    rig.press(TAP);
    expect(exits).toEqual([]);
    rig.press(TAP);
    expect(exits).toEqual([{ type: "choices" }]);
  });

  it("in replay both ways out return to Compose", () => {
    const first = startTour("replay");
    first.rig.press(HOLD);
    expect(first.exits).toEqual([{ type: "compose" }]);
    const second = startTour("replay");
    second.rig.press(LONG_HOLD);
    expect(second.exits).toEqual([{ type: "compose" }]);
  });

  it("opens on the card it is given", () => {
    const { controller } = startTour("first-run", false, 3);
    expect(controller.getSnapshot().card).toBe(3);
  });

  it("plays the illustration once and then rests on its complete frame", () => {
    const { rig, controller } = startTour("first-run", false, 3);
    expect(controller.getSnapshot().frame.menuHighlight).toBe("Space");
    rig.clock.set(rig.clock.now() + 60_000);
    rig.scheduler.runFrame();
    expect(controller.getSnapshot().frame).toBe(ILLUSTRATIONS[3]?.timeline.completedFrame);
    expect(rig.scheduler.pending).toBe(0);
  });

  it("shows the complete frame at once under reduced motion", () => {
    const { controller } = startTour("first-run", true, 3);
    expect(controller.getSnapshot().frame).toBe(ILLUSTRATIONS[3]?.timeline.completedFrame);
  });
});
