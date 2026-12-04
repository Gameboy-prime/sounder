import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { memoryStorage } from "./test-helpers";
import {
  WELCOME_CHOICE_KEY,
  createWelcomeChoiceStore,
  parseWelcomeChoice,
} from "./welcome-choice-store";

describe("welcome choice", () => {
  // Feature: settings-and-learn, Property 14: welcome choice reads total
  it("Property 14: any stored value reads as a valid choice or no choice, and never throws", () => {
    const stored = fc.oneof(
      fc.string(),
      fc.jsonValue().map((value) => JSON.stringify(value)),
      fc
        .record({ version: fc.anything(), chosen: fc.anything() }, { requiredKeys: [] })
        .map((value) => JSON.stringify(value)),
    );
    fc.assert(
      fc.property(stored, (raw) => {
        const choice = parseWelcomeChoice(raw);
        expect([null, "start", "learn"]).toContain(choice);
        const parsed: unknown = (() => {
          try {
            return JSON.parse(raw);
          } catch {
            return null;
          }
        })();
        const wellFormed =
          typeof parsed === "object" &&
          parsed !== null &&
          (parsed as { version?: unknown }).version === 1 &&
          ["start", "learn"].includes((parsed as { chosen?: unknown }).chosen as string);
        if (!wellFormed) expect(choice).toBeNull();
        const store = createWelcomeChoiceStore(memoryStorage({ [WELCOME_CHOICE_KEY]: raw }));
        expect(store.get()).toBe(choice);
      }),
      { numRuns: 300 },
    );
  });
});
