import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { extractLearning, hasLetter } from "../../compose";
import { createRig } from "./test-helpers";
import type { Rig } from "./test-helpers";

type Step =
  | { readonly kind: "press"; readonly ms: number; readonly gap: number }
  | { readonly kind: "pattern"; readonly pattern: string };

const stepArb: fc.Arbitrary<Step> = fc.oneof(
  {
    weight: 6,
    arbitrary: fc
      .tuple(fc.constantFrom(240, 240, 720, 720, 2000), fc.constantFrom(240, 1010, 2500))
      .map(([ms, gap]): Step => ({ kind: "press", ms, gap })),
  },
  // Whole letters and the Speak prosign, so speaking happens often enough to matter.
  {
    weight: 2,
    arbitrary: fc
      .constantFrom(".-.-.", "-.", "..", ".", "....", ".-..")
      .map((pattern): Step => ({ kind: "pattern", pattern })),
  },
);

function run(rig: Rig, step: Step): void {
  if (step.kind === "press") {
    rig.press(step.ms);
    rig.settle(step.gap);
    return;
  }
  for (const ch of step.pattern) {
    rig.press(ch === "." ? 240 : 720);
    rig.settle(240);
  }
  rig.settle(1010);
}

describe("learning through the controller", () => {
  // Feature: suggestions-and-shorthand, Property 15: Only speaking and clearing change what is learned
  it("changes the vocabulary only when a message is spoken or the clear is confirmed", () => {
    fc.assert(
      fc.property(fc.array(stepArb, { minLength: 1, maxLength: 40 }), (steps) => {
        const rig = createRig({
          suggestions: { loadWordList: () => new Promise<string>(() => {}) },
        });
        const vocabulary = rig.vocabulary;
        const service = rig.suggestions;
        if (!vocabulary || !service) throw new Error("rig without suggestions");
        let clears = 0;
        const clear = service.clearLearned.bind(service);
        service.clearLearned = () => {
          clears++;
          clear();
        };
        const spokenWords = new Set<string>();
        for (const step of steps) {
          const revision = vocabulary.getView().revision;
          const spokenBefore = rig.speaker.spoken.length;
          const clearsBefore = clears;
          run(rig, step);
          const newlySpoken = rig.speaker.spoken.slice(spokenBefore);
          for (const text of newlySpoken)
            for (const w of extractLearning(text).words) spokenWords.add(w);
          const shouldChange =
            newlySpoken.some((t) => t.split(/\s+/).some((w) => hasLetter(w))) ||
            clears > clearsBefore;
          expect(vocabulary.getView().revision !== revision).toBe(shouldChange);
        }
        for (const word of vocabulary.getView().learned.keys())
          expect(spokenWords.has(word), word).toBe(true);
      }),
      { numRuns: 100 },
    );
  });
});
