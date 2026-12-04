import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { suggestionAnnouncement, suggestionKey } from "./suggestion-announce";
import type { SuggestionView } from "./suggestion-view";

const viewArb: fc.Arbitrary<SuggestionView> = fc
  .tuple(
    fc.constantFrom("water", "want", "was", "Water", "wtr, shorthand for Water"),
    fc.constantFrom<SuggestionView["kind"]>("completion", "expansion", "next-word"),
  )
  .map(([label, kind]) => ({
    id: "suggestion-0",
    kind,
    text: label.toLowerCase(),
    display: label,
    label,
    spokenLabel: label,
  }));
const listArb = fc.uniqueArray(viewArb, {
  selector: (view) => view.spokenLabel,
  maxLength: 3,
});

describe("suggestion announcements", () => {
  // Feature: suggestions-and-shorthand, Property 22: Suggestion announcements happen only on change
  it("announce only transitions to a different, non-empty list", () => {
    fc.assert(
      fc.property(
        fc.string(),
        listArb,
        fc.array(listArb, { maxLength: 12 }),
        (previousKey, list, sequence) => {
          const result = suggestionAnnouncement(previousKey, list);
          expect(result.key).toBe(suggestionKey(list));
          if (list.length === 0 || suggestionKey(list) === previousKey)
            expect(result.text).toBeNull();
          else
            expect(result.text).toBe(`Suggestions: ${list.map((s) => s.spokenLabel).join(", ")}`);

          let key = "";
          let announced = 0;
          let expected = 0;
          let previousList: readonly SuggestionView[] = [];
          for (const next of sequence) {
            const r = suggestionAnnouncement(key, next);
            if (r.text !== null) announced++;
            if (next.length > 0 && suggestionKey(next) !== suggestionKey(previousList)) expected++;
            key = r.key;
            previousList = next;
          }
          expect(announced).toBe(expected);
        },
      ),
      { numRuns: 300 },
    );
  });
});
