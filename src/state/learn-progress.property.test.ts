import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { LEARN_PROGRESS_KEY, migrateProgress, serialiseProgress } from "./learn-progress";
import type { LearnProgress, LessonLengths } from "./learn-progress";
import { createLearnProgressStore } from "./learn-progress-store";
import { memoryStorage } from "./test-helpers";

const LENGTHS: LessonLengths = new Map([
  [1, 7],
  [2, 12],
  [3, 13],
  [4, 12],
  [5, 16],
  [6, 14],
]);

function expectValid(progress: LearnProgress): void {
  expect(progress.finished).toEqual([...new Set(progress.finished)].sort((a, b) => a - b));
  for (const lesson of progress.finished) expect(LENGTHS.has(lesson)).toBe(true);
  if (progress.inProgress) {
    const length = LENGTHS.get(progress.inProgress.lesson);
    expect(length).toBeDefined();
    expect(Number.isInteger(progress.inProgress.position)).toBe(true);
    expect(progress.inProgress.position).toBeGreaterThanOrEqual(0);
    expect(progress.inProgress.position).toBeLessThan(length ?? 0);
  }
}

describe("learn progress", () => {
  // Feature: settings-and-learn, Property 12: learn progress is always valid
  it("Property 12: any stored value reads as valid progress and never throws", () => {
    const stored = fc.oneof(
      fc.anything(),
      fc.record(
        {
          version: fc.oneof(fc.constant(1), fc.anything()),
          progress: fc.record(
            {
              finished: fc.oneof(fc.array(fc.integer({ min: -2, max: 9 })), fc.anything()),
              inProgress: fc.oneof(
                fc.record({ lesson: fc.integer({ min: -2, max: 9 }), position: fc.double() }),
                fc.record({ lesson: fc.anything(), position: fc.integer({ min: -3, max: 20 }) }),
                fc.anything(),
              ),
            },
            { requiredKeys: [] },
          ),
        },
        { requiredKeys: [] },
      ),
    );
    fc.assert(
      fc.property(stored, (value) => {
        expectValid(migrateProgress(value, LENGTHS));
        const raw = JSON.stringify(value) ?? "null";
        const store = createLearnProgressStore(
          LENGTHS,
          memoryStorage({ [LEARN_PROGRESS_KEY]: raw }),
        );
        expectValid(store.get());
      }),
      { numRuns: 300 },
    );
  });

  // Feature: settings-and-learn, Property 13: learn progress round trip
  it("Property 13: valid progress survives storing and reading back unchanged", () => {
    const valid: fc.Arbitrary<LearnProgress> = fc.record({
      finished: fc.subarray([1, 2, 3, 4, 5, 6]),
      inProgress: fc.option(
        fc.integer({ min: 1, max: 6 }).chain((lesson) =>
          fc.record({
            lesson: fc.constant(lesson),
            position: fc.integer({ min: 0, max: (LENGTHS.get(lesson) ?? 1) - 1 }),
          }),
        ),
      ),
    });
    fc.assert(
      fc.property(valid, (progress) => {
        expect(migrateProgress(JSON.parse(serialiseProgress(progress)), LENGTHS)).toEqual(progress);
      }),
      { numRuns: 300 },
    );
  });
});
