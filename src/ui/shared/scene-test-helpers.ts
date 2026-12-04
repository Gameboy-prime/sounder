/**
 * The two properties every scene must have, checked for any timeline: it rests on its
 * completed frame and loops (Property 9), and no field of the picture changes more than three
 * times in any second (Property 10). Used by the tests of the demonstration and the tour
 * illustrations. Never imported by production code.
 */

import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { SceneFrame, Timeline } from "./demo-timeline";

const FIELDS: readonly (keyof SceneFrame)[] = [
  "tape",
  "message",
  "keyPressed",
  "spokenLine",
  "holdMs",
  "treePath",
  "suggestion",
  "menuHighlight",
];
const WINDOW_MS = 1000;
const MAX_CHANGES_PER_WINDOW = 3;

/** The instants, over two loops, at which `field` differs from the instant before. */
function changeInstants(timeline: Timeline, field: keyof SceneFrame): number[] {
  const instants: number[] = [];
  let previous = JSON.stringify(timeline.frameAt(0)[field]);
  for (let t = 1; t < timeline.periodMs * 2; t++) {
    const current = JSON.stringify(timeline.frameAt(t)[field]);
    if (current !== previous) instants.push(t);
    previous = current;
  }
  return instants;
}

export function describeSceneProperties(name: string, timeline: Timeline): void {
  describe(`${name} scene`, () => {
    it("Feature: first-impressions, Property 9: rests on its completed frame and loops", () => {
      fc.assert(
        fc.property(
          fc.integer({ min: timeline.playMs, max: timeline.periodMs - 1 }),
          fc.integer({ min: 0, max: timeline.periodMs * 3 }),
          (restMs, anyMs) => {
            expect(timeline.frameAt(restMs)).toEqual(timeline.completedFrame);
            expect(timeline.frameAt(anyMs + timeline.periodMs)).toEqual(timeline.frameAt(anyMs));
          },
        ),
        { numRuns: 200 },
      );
    });

    it("Feature: first-impressions, Property 10: changes no field more than three times a second", () => {
      const instants = FIELDS.map((field) => changeInstants(timeline, field));
      fc.assert(
        fc.property(fc.integer({ min: 0, max: timeline.periodMs * 2 }), (start) => {
          for (const fieldInstants of instants) {
            const inWindow = fieldInstants.filter((t) => t > start && t <= start + WINDOW_MS);
            expect(inWindow.length).toBeLessThanOrEqual(MAX_CHANGES_PER_WINDOW);
          }
        }),
        { numRuns: 300 },
      );
    });
  });
}
