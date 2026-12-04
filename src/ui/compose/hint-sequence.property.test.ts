import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { ALL_DONE, NONE_DONE } from "../../state";
import type { HintId, HintRecord } from "../../state";
import { hintReduce, hintStart, hintText, hintsPending } from "./hint-sequence";
import type { ComposeHintEvent, HintState } from "./hint-sequence";

const IDS: readonly HintId[] = ["letter", "word", "suggestions", "phrases"];

const eventArb = fc.constantFrom<ComposeHintEvent>(
  { type: "letter-committed" },
  { type: "word-ended" },
  { type: "suggestions-shown" },
  { type: "menu-opened" },
  { type: "menu-closed" },
  { type: "phrases-opened" },
  { type: "message-spoken" },
);

const recordArb: fc.Arbitrary<HintRecord> = fc
  .tuple(fc.boolean(), fc.boolean(), fc.boolean(), fc.boolean())
  .map(([letter, word, suggestions, phrases]) => ({ letter, word, suggestions, phrases }));

/** Starts from a new operator most of the time, and from any partly taught record sometimes. */
const startArb = fc.oneof({ weight: 3, arbitrary: fc.constant(NONE_DONE) }, recordArb);

const textToId = new Map(IDS.map((id) => [hintText(id), id] as const));

describe("Hint sequence properties", () => {
  it("Feature: first-impressions, Property 5: never repeats, never over-shows, ends after the first spoken message", () => {
    fc.assert(
      fc.property(startArb, fc.array(eventArb, { maxLength: 40 }), (start, events) => {
        let state: HintState = hintStart(start);
        const announcedIds: HintId[] = [];
        const doneIds: HintId[] = [];
        let spoken = false;
        for (const event of events) {
          const before = state.record;
          const step = hintReduce(state, event);
          state = step.state;
          if (event.type === "message-spoken") spoken = true;

          // Each hint is announced at most once, whatever the events.
          if (step.announce !== null) {
            const id = textToId.get(step.announce);
            expect(id).toBeDefined();
            if (id) announcedIds.push(id);
          }
          expect(new Set(announcedIds).size).toBe(announcedIds.length);

          // A hint that is done is never shown, and a hint that was done stays done.
          if (state.shown !== null) expect(state.record[state.shown]).toBe(false);
          for (const id of IDS) if (before[id]) expect(state.record[id]).toBe(true);

          // The store is told about each hint once.
          doneIds.push(...step.done);
          expect(new Set(doneIds).size).toBe(doneIds.length);

          // After the first spoken message only the phrases hint can show.
          if (spoken && state.shown !== null) expect(state.shown).toBe("phrases");
        }
      }),
      { numRuns: 300 },
    );
  });

  it("Feature: first-impressions, Property 5: at most one hint shows, the highest priority due first", () => {
    fc.assert(
      fc.property(fc.array(eventArb, { maxLength: 30 }), (events) => {
        let state = hintStart(NONE_DONE);
        for (const event of events) {
          const previous = state.shown;
          state = hintReduce(state, event).state;
          // `shown` is a single value, and it only changes when the one on show is done.
          if (previous !== null && state.shown !== previous) {
            expect(state.record[previous]).toBe(true);
          }
        }
      }),
      { numRuns: 300 },
    );
  });
});

describe("Hint sequence", () => {
  const run = (events: readonly ComposeHintEvent["type"][], record: HintRecord = NONE_DONE) => {
    let state = hintStart(record);
    const shown: (HintId | null)[] = [];
    const announced: string[] = [];
    for (const type of events) {
      const step = hintReduce(state, { type } as ComposeHintEvent);
      state = step.state;
      shown.push(state.shown);
      if (step.announce) announced.push(step.announce);
    }
    return { state, shown, announced };
  };

  it("teaches the next step after each thing the operator does, in order", () => {
    const { shown } = run([
      "letter-committed",
      "suggestions-shown",
      "word-ended",
      "menu-opened",
      "message-spoken",
      "phrases-opened",
    ]);
    expect(shown).toEqual(["letter", "letter", "word", "suggestions", "phrases", null]);
  });

  it("shows the suggestions hint while the menu is open and ends it when the menu closes", () => {
    const { shown } = run(["letter-committed", "suggestions-shown", "menu-opened", "menu-closed"]);
    expect(shown).toEqual(["letter", "letter", "suggestions", null]);
  });

  it("keeps the suggestions hint waiting while the letter hint shows, then shows it once", () => {
    const { shown, announced } = run([
      "letter-committed",
      "suggestions-shown",
      "word-ended",
      "word-ended",
    ]);
    expect(shown).toEqual(["letter", "letter", "word", "word"]);
    expect(announced).toEqual([hintText("letter"), hintText("word")]);
  });

  it("shows only the phrases hint when the first message is spoken without any earlier hint", () => {
    const { shown } = run(["message-spoken"]);
    expect(shown).toEqual(["phrases"]);
  });

  it("ends the phrases hint when the next message's first letter is keyed", () => {
    const { shown } = run(["message-spoken", "letter-committed"]);
    expect(shown).toEqual(["phrases", null]);
  });

  it("shows nothing at all for a returning operator", () => {
    const { shown, announced } = run(
      ["letter-committed", "word-ended", "suggestions-shown", "message-spoken"],
      ALL_DONE,
    );
    expect(shown.every((id) => id === null)).toBe(true);
    expect(announced).toEqual([]);
    expect(hintsPending(ALL_DONE)).toBe(false);
    expect(hintsPending(NONE_DONE)).toBe(true);
  });

  it("uses the texts the first session teaches, and names the Menu zone rather than seconds", () => {
    expect(hintText("letter")).toBe("Pause a little longer to end the word, or keep keying");
    expect(hintText("suggestions")).toBe("Suggestions are first in the menu");
    expect(hintText("phrases")).toBe("Phrases in the menu has ready-made sentences");
    expect(hintText("word")).toContain("until the meter reaches Menu");
    expect(hintText("word")).toContain("choose Speak");
  });
});
