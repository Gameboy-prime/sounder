import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  READY_OFFLINE_TEXT,
  UPDATE_READY_TEXT,
  initialPwaNotesState,
  pwaNotesReduce,
} from "./pwa-notes";
import type { PwaEffect, PwaNotesEvent, PwaNotesState } from "./pwa-notes";

const eventArb: fc.Arbitrary<PwaNotesEvent> = fc.oneof(
  fc.boolean().map((seenStored): PwaNotesEvent => ({ type: "offline-ready", seenStored })),
  fc.constant<PwaNotesEvent>({ type: "need-refresh" }),
  fc.constant<PwaNotesEvent>({ type: "switch-down" }),
  fc.constant<PwaNotesEvent>({ type: "switch-up" }),
  fc.boolean().map((alarmActive): PwaNotesEvent => ({ type: "apply-requested", alarmActive })),
);
const eventsArb = fc.array(eventArb, { maxLength: 60 });

interface Step {
  readonly event: PwaNotesEvent;
  readonly before: PwaNotesState;
  readonly after: PwaNotesState;
  readonly effects: readonly PwaEffect[];
}

function trace(events: readonly PwaNotesEvent[]): Step[] {
  const steps: Step[] = [];
  let state = initialPwaNotesState();
  for (const event of events) {
    const result = pwaNotesReduce(state, event);
    steps.push({ event, before: state, after: result.state, effects: result.effects });
    state = result.state;
  }
  return steps;
}

describe("PWA notes reducer properties", () => {
  // Feature: offline-and-deploy, Property 1: ready note visibility follows the model
  it("Property 1: ready note visibility follows the model", () => {
    fc.assert(
      fc.property(eventsArb, (events) => {
        let shown = false;
        let everShown = false;
        let pressSeen = false;
        for (const step of trace(events)) {
          let becameShown = false;
          const { event } = step;
          if (event.type === "offline-ready" && !event.seenStored && !everShown) {
            shown = true;
            everShown = true;
            pressSeen = false;
            becameShown = true;
          } else if (event.type === "switch-down" && shown) {
            pressSeen = true;
          } else if (event.type === "switch-up" && shown && pressSeen) {
            shown = false;
            pressSeen = false;
          }
          expect(step.after.readyNote).toBe(shown ? "shown" : "hidden");
          expect(step.effects.includes("store-seen")).toBe(becameShown);
        }
      }),
      { numRuns: 300 },
    );
  });

  // Feature: offline-and-deploy, Property 2: Each PWA announcement is made at most once per load
  it("Property 2: each PWA announcement is made at most once per load", () => {
    fc.assert(
      fc.property(eventsArb, (events) => {
        const steps = trace(events);
        const made: string[] = [];
        let lastId = 0;
        let becameShown = 0;
        for (const step of steps) {
          if (step.before.readyNote === "hidden" && step.after.readyNote === "shown") becameShown++;
          const id = step.after.announcement?.id ?? 0;
          if (id !== lastId) {
            expect(id).toBeGreaterThan(lastId);
            expect(["offline-ready", "need-refresh"]).toContain(step.event.type);
            made.push(step.after.announcement?.text ?? "");
            lastId = id;
          }
        }
        expect(made.filter((text) => text === READY_OFFLINE_TEXT)).toHaveLength(becameShown);
        expect(becameShown).toBeLessThanOrEqual(1);
        const hasRefresh = events.some((event) => event.type === "need-refresh");
        expect(made.filter((text) => text === UPDATE_READY_TEXT)).toHaveLength(hasRefresh ? 1 : 0);
      }),
      { numRuns: 300 },
    );
  });

  // Feature: offline-and-deploy, Property 3: An update is applied only by the operator, once, with the Alarm idle
  it("Property 3: an update is applied only by the operator, once, with the Alarm idle", () => {
    fc.assert(
      fc.property(eventsArb, (events) => {
        let applied = 0;
        let refreshSeen = false;
        for (const step of trace(events)) {
          if (step.event.type === "need-refresh") refreshSeen = true;
          if (!step.effects.includes("apply-update")) continue;
          applied++;
          expect(step.event.type).toBe("apply-requested");
          if (step.event.type === "apply-requested") expect(step.event.alarmActive).toBe(false);
          expect(refreshSeen).toBe(true);
        }
        expect(applied).toBeLessThanOrEqual(1);
      }),
      { numRuns: 300 },
    );
  });
});
