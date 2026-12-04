import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { TOUR_CARDS } from "./tour-cards";
import { FIRST_CARD, LAST_CARD, tourReduce, tourStart } from "./tour-nav";
import type { TourGesture, TourMode, TourState } from "./tour-nav";

const modes = fc.constantFrom<TourMode>("first-run", "replay");
const gestures = fc.constantFrom<TourGesture>("next", "skip", "back");
const gestureRuns = fc.array(gestures, { maxLength: 40 });

/** Every state the navigator can be in, reached by pressing from a start. */
const reachable = fc
  .tuple(modes, fc.integer({ min: FIRST_CARD, max: LAST_CARD }), gestureRuns)
  .map(([mode, card, run]) => {
    let state: TourState = tourStart(mode, card);
    for (const gesture of run) {
      const result = tourReduce(state, gesture);
      if (result.exit === null) state = result.state;
    }
    return state;
  });

describe("Tour navigator properties", () => {
  it("Feature: first-impressions, Property 1: always a way back and a way out", () => {
    fc.assert(
      fc.property(reachable, (state) => {
        const back = tourReduce(state, "back");
        if (state.card > FIRST_CARD) {
          expect(back.exit).toBeNull();
          expect(back.state.card).toBe(state.card - 1);
        } else {
          expect(back.exit).toEqual({ type: state.mode === "first-run" ? "welcome" : "compose" });
        }
        const skip = tourReduce(state, "skip");
        expect(skip.exit).toEqual({ type: state.mode === "first-run" ? "choices" : "compose" });
      }),
      { numRuns: 200 },
    );
  });

  it("Feature: first-impressions, Property 2: a tap moves forward by exactly one card or leaves", () => {
    fc.assert(
      fc.property(reachable, (state) => {
        const next = tourReduce(state, "next");
        if (state.card < LAST_CARD) {
          expect(next.exit).toBeNull();
          expect(next.state.card).toBe(state.card + 1);
        } else {
          expect(next.exit).toEqual({ type: state.mode === "first-run" ? "choices" : "compose" });
          expect(next.state).toEqual(state);
        }
      }),
      { numRuns: 200 },
    );
  });

  it("Feature: first-impressions, Property 3: a hold in the first-run tour reaches the welcome choices", () => {
    fc.assert(
      fc.property(reachable, (state) => {
        fc.pre(state.mode === "first-run");
        expect(tourReduce(state, "skip").exit).toEqual({ type: "choices" });
      }),
      { numRuns: 200 },
    );
  });

  it("Feature: first-impressions, Property 4: the card index stays in range", () => {
    fc.assert(
      fc.property(modes, fc.integer({ min: -5, max: 9 }), gestureRuns, (mode, start, run) => {
        let state = tourStart(mode, start);
        for (const gesture of run) {
          const result = tourReduce(state, gesture);
          state = result.state;
          expect(state.card).toBeGreaterThanOrEqual(FIRST_CARD);
          expect(state.card).toBeLessThanOrEqual(LAST_CARD);
        }
      }),
      { numRuns: 200 },
    );
  });
});

describe("Tour navigator", () => {
  it("has four cards, each with a headline and one or two short lines", () => {
    expect(TOUR_CARDS).toHaveLength(LAST_CARD + 1);
    for (const card of TOUR_CARDS) {
      expect(card.headline.length).toBeGreaterThan(0);
      expect(card.lines.length).toBeGreaterThanOrEqual(1);
      expect(card.lines.length).toBeLessThanOrEqual(2);
      expect([card.headline, ...card.lines].join(" ")).not.toContain("!");
    }
  });

  it("says the new card once when it changes and nothing when the tour leaves", () => {
    const first = tourStart("first-run");
    expect(tourReduce(first, "next").announce).toMatch(/^2 of 4\. Tap for a dot/);
    expect(tourReduce(tourStart("first-run", LAST_CARD), "back").announce).toMatch(/^3 of 4\./);
    expect(tourReduce(first, "skip").announce).toBeNull();
    expect(tourReduce(first, "back").announce).toBeNull();
  });

  it("starts on the last card when the Welcome choices go back", () => {
    expect(tourStart("first-run", LAST_CARD).card).toBe(3);
    expect(tourStart("first-run", 99).card).toBe(3);
  });
});
