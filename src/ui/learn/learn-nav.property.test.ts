/**
 * Property test for the Learn navigator: on the lesson list and at the end of the Guide, the
 * highlight stays on an item whatever the gestures, and a tap always announces that item.
 */
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { LESSONS } from "../../data";
import { learnNavReduce } from "./learn-nav";
import type { LearnNavContext } from "./learn-nav";
import { GUIDE_END_ITEMS, lessonCards } from "./learn-views";
import type { LearnListView } from "./learn-views";

const CONTEXT: LearnNavContext = {
  cards: lessonCards(LESSONS, { finished: [], inProgress: null }, new Map()),
  lessons: LESSONS,
};

const viewArb: fc.Arbitrary<LearnListView> = fc.oneof(
  fc.nat(CONTEXT.cards.length - 1).map((index): LearnListView => ({ kind: "list", index })),
  fc
    .record({ from: fc.constantFrom("welcome" as const, "list" as const), index: fc.nat(2) })
    .map(({ from, index }): LearnListView => ({ kind: "guide-end", from, index })),
);

describe("learn navigator", () => {
  it("Feature: code-health, Property 8: the Learn list scan stays in bounds and announces each item", () => {
    fc.assert(
      fc.property(viewArb, fc.nat(30), (start, taps) => {
        let view = start;
        const length = view.kind === "list" ? CONTEXT.cards.length : GUIDE_END_ITEMS.length;
        for (let i = 0; i < taps; i++) {
          const result = learnNavReduce(view, "next", CONTEXT);
          view = result.view;
          expect(view.index).toBeGreaterThanOrEqual(0);
          expect(view.index).toBeLessThan(length);
          expect(result.effects).toHaveLength(1);
          expect(result.effects[0]?.type).toBe("announce");
        }
        expect(view.index).toBe((start.index + taps) % length);
      }),
      { numRuns: 200 },
    );
  });

  it("Feature: code-health, Property 8: a hold or a long hold always plays the cue and leads somewhere", () => {
    fc.assert(
      fc.property(viewArb, fc.constantFrom("choose" as const, "back" as const), (view, gesture) => {
        const result = learnNavReduce(view, gesture, CONTEXT);
        expect(result.effects[0]).toEqual({ type: "item-chosen" });
        expect(result.effects).toHaveLength(2);
      }),
      { numRuns: 200 },
    );
  });
});
