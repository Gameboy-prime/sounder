/**
 * Property tests for the one storage path every store uses: what one visit saves the next
 * visit reads back, and data written by a newer Sounder is never overwritten by this one.
 */
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { LEARN_PROGRESS_KEY } from "./learn-progress";
import type { LearnProgress } from "./learn-progress";
import { createLearnProgressStore } from "./learn-progress-store";
import { PHRASES_KEY } from "./phrases";
import { createPhrasesStore } from "./phrases-store";
import { SETTINGS_KEY } from "./settings";
import { createSettingsStore } from "./settings-store";
import { memoryStorage } from "./test-helpers";
import { WELCOME_CHOICE_KEY, createWelcomeChoiceStore } from "./welcome-choice-store";
import type { WelcomeChoice } from "./welcome-choice-store";

const RUNS = { numRuns: 200 };
const LENGTHS = new Map([
  [1, 7],
  [2, 12],
  [3, 9],
]);

/** A stored value as a newer Sounder might write it: a later version and any shape. */
const newerArb = fc
  .tuple(fc.integer({ min: 3, max: 1000 }), fc.jsonValue())
  .map(([version, state]) => JSON.stringify({ version, state, progress: state, chosen: state }));

/** Each versioned store: open it on `storage` and change it the way a screen does. */
const STORES: readonly {
  readonly name: string;
  readonly key: string;
  openAndChange(storage: Storage): { persistence(): string };
}[] = [
  {
    name: "settings",
    key: SETTINGS_KEY,
    openAndChange(storage) {
      const store = createSettingsStore(storage);
      store.setVolume(0.5);
      return store;
    },
  },
  {
    name: "phrases",
    key: PHRASES_KEY,
    openAndChange(storage) {
      const store = createPhrasesStore(storage);
      store.add("Turn the light off");
      return store;
    },
  },
  {
    name: "welcome choice",
    key: WELCOME_CHOICE_KEY,
    openAndChange(storage) {
      const store = createWelcomeChoiceStore(storage);
      store.set("learn");
      return store;
    },
  },
  {
    name: "learn progress",
    key: LEARN_PROGRESS_KEY,
    openAndChange(storage) {
      const store = createLearnProgressStore(LENGTHS, storage);
      store.savePosition(1, 2);
      return store;
    },
  },
];

describe("guarded storage", () => {
  it("Feature: code-health, Property 11: data from a newer version is never overwritten", () => {
    fc.assert(
      fc.property(fc.constantFrom(...STORES), newerArb, (entry, newer) => {
        const storage = memoryStorage({ [entry.key]: newer });
        const store = entry.openAndChange(storage);
        expect(storage.getItem(entry.key), entry.name).toBe(newer);
        expect(store.persistence(), entry.name).toBe("memory-only");
      }),
      RUNS,
    );
  });

  it("Feature: code-health, Property 10: a welcome choice saved on one visit is read on the next", () => {
    fc.assert(
      fc.property(
        fc.array(fc.constantFrom<WelcomeChoice | null>("start", "learn", null)),
        (steps) => {
          const storage = memoryStorage();
          const first = createWelcomeChoiceStore(storage);
          for (const step of steps) {
            if (step === null) first.clear();
            else first.set(step);
          }
          expect(createWelcomeChoiceStore(storage).get()).toBe(first.get());
          expect(first.persistence()).toBe("saved");
        },
      ),
      RUNS,
    );
  });

  it("Feature: code-health, Property 10: lesson progress saved on one visit is read on the next", () => {
    const stepArb = fc.oneof(
      fc
        .tuple(fc.constantFrom(1, 2, 3), fc.nat(6))
        .map(([lesson, position]) => ({ kind: "position" as const, lesson, position })),
      fc.constantFrom(1, 2, 3).map((lesson) => ({ kind: "finished" as const, lesson })),
      fc.constant({ kind: "reset" as const }),
    );
    fc.assert(
      fc.property(fc.array(stepArb, { maxLength: 10 }), (steps) => {
        const storage = memoryStorage();
        const first = createLearnProgressStore(LENGTHS, storage);
        for (const step of steps) {
          if (step.kind === "position") first.savePosition(step.lesson, step.position);
          else if (step.kind === "finished") first.markFinished(step.lesson);
          else first.reset();
        }
        const saved: LearnProgress = first.get();
        expect(createLearnProgressStore(LENGTHS, storage).get()).toEqual(saved);
      }),
      RUNS,
    );
  });
});
