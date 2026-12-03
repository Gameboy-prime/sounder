import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { LESSONS } from "../data/lessons";
import {
  buildTargets,
  currentTarget,
  lessonReduce,
  startGuide,
  startLesson,
} from "./lesson-engine";
import type { LessonEvent, LessonState } from "./lesson-engine";

const letter = fc.constantFrom(..."ABCDEFGHIJKLMNOPQRSTUVWXYZ".split(""));

const event: fc.Arbitrary<LessonEvent> = fc.oneof(
  letter.map((value) => ({ type: "letter" as const, value })),
  fc
    .constantFrom("dot" as const, "dash" as const)
    .map((value) => ({ type: "element" as const, value })),
  fc.constant({ type: "wrong" as const }),
  fc.constant({ type: "back" as const }),
  fc.constant({ type: "restart" as const }),
);

/** A Guide or a Lesson over arbitrary letters and words, from its start or a saved position. */
const initialState: fc.Arbitrary<LessonState> = fc.oneof(
  fc.array(letter, { maxLength: 6 }).map((letters) => startGuide(letters)),
  fc
    .tuple(
      fc.integer({ min: 1, max: 6 }),
      fc.array(letter, { minLength: 1, maxLength: 6 }),
      fc.array(
        fc.array(letter, { minLength: 1, maxLength: 5 }).map((l) => l.join("")),
        {
          maxLength: 2,
        },
      ),
      fc.nat(30),
    )
    .map(([lesson, letters, words, position]) =>
      startLesson(lesson, buildTargets(letters, words), position),
    ),
);

/** Events that are mostly the target, so runs get deep into a lesson and finish it. */
function towardsTarget(state: LessonState, noise: LessonEvent): LessonEvent {
  const target = currentTarget(state);
  if (target === null) return noise;
  return target.kind === "letter"
    ? { type: "letter", value: target.letter }
    : { type: "element", value: target.element };
}

describe("Lesson engine", () => {
  // Feature: settings-and-learn, Property 7: Lesson engine advances exactly on the target letter
  it("Property 7: the position moves on by one exactly when the target is produced", () => {
    fc.assert(
      fc.property(
        initialState,
        fc.array(fc.tuple(fc.boolean(), event), { maxLength: 60 }),
        (start, steps) => {
          let state = start;
          for (const [aim, noise] of steps) {
            const input = aim ? towardsTarget(state, noise) : noise;
            const target = currentTarget(state);
            const next = lessonReduce(state, input).state;
            const hit =
              target !== null &&
              ((input.type === "letter" &&
                target.kind === "letter" &&
                input.value.toUpperCase() === target.letter) ||
                (input.type === "element" &&
                  target.kind === "element" &&
                  input.value === target.element));
            if (input.type === "restart" && state.finished) {
              expect(next.position).toBe(0);
            } else {
              expect(next.position).toBe(state.position + (hit ? 1 : 0));
            }
            expect(next.position).toBeGreaterThanOrEqual(0);
            expect(next.position).toBeLessThanOrEqual(next.targets.length);
            expect(next.finished).toBe(next.position >= next.targets.length);
            state = next;
          }
        },
      ),
      { numRuns: 300 },
    );
  });

  // Feature: settings-and-learn, Property 8: Lesson engine always offers a way back
  it("Property 8: every reachable state answers a long hold with leave and the position to save", () => {
    fc.assert(
      fc.property(initialState, fc.array(event, { maxLength: 60 }), (start, events) => {
        let state = start;
        for (const input of [{ type: "back" as const }, ...events]) {
          const back = lessonReduce(state, { type: "back" });
          expect(back.effects).toContainEqual({ type: "leave", position: state.position });
          state = lessonReduce(state, input).state;
        }
        expect(lessonReduce(state, { type: "back" }).effects).toContainEqual({
          type: "leave",
          position: state.position,
        });
      }),
      { numRuns: 300 },
    );
  });

  // Feature: settings-and-learn, Property 9: Target letters are the lesson letters then the practice words
  it("Property 9: each lesson asks for its letters in order, then its practice words letter by letter", () => {
    fc.assert(
      fc.property(fc.constantFrom(...LESSONS), (lesson) => {
        const words = lesson.practice.map((item) => item.text);
        const targets = buildTargets(lesson.letters, words).map((t) =>
          t.kind === "letter" ? t.letter : t.element,
        );
        expect(targets).toEqual([...lesson.letters, ...words.join("").toUpperCase()]);
      }),
      { numRuns: 100 },
    );
  });
});
