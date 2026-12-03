import { describe, expect, it } from "vitest";
import type { Suggestion } from "../../compose";
import { suggestionViews } from "./suggestion-view";

const finishedWater: Suggestion = {
  kind: "expansion",
  text: "water",
  trigger: "Wtr",
  source: "shorthand",
  replaces: "finished-word",
};

describe("suggestionViews", () => {
  it('labels a finished-word expansion on "Wtr " as "wtr → Water"', () => {
    const [view] = suggestionViews("Wtr ", [finishedWater]);
    expect(view).toMatchObject({
      kind: "expansion",
      text: "water",
      display: "Water",
      label: "wtr \u2192 Water",
      spokenLabel: "wtr, shorthand for Water",
      replaces: "finished-word",
    });
  });

  it('shows "water" for a finished-word expansion on "I need wtr "', () => {
    const [view] = suggestionViews("I need wtr ", [{ ...finishedWater, trigger: "wtr" }]);
    expect(view?.display).toBe("water");
    expect(view?.label).toBe("wtr \u2192 water");
  });

  it("leaves a Completion_Mode view unchanged", () => {
    const views = suggestionViews("Wtr", [
      { kind: "expansion", text: "water", trigger: "Wtr", source: "shorthand" },
      { kind: "completion", text: "wtrs" },
    ]);
    expect(views).toEqual([
      {
        id: "suggestion-0",
        kind: "expansion",
        text: "water",
        trigger: "wtr",
        display: "Water",
        label: "wtr \u2192 Water",
        spokenLabel: "wtr, shorthand for Water",
      },
      {
        id: "suggestion-1",
        kind: "completion",
        text: "wtrs",
        display: "Wtrs",
        label: "Wtrs",
        spokenLabel: "Wtrs",
      },
    ]);
  });

  it("a next word on a message with a space is appended, not replaced", () => {
    const [view] = suggestionViews("I need ", [{ kind: "next-word", text: "water" }]);
    expect(view).toEqual({
      id: "suggestion-0",
      kind: "next-word",
      text: "water",
      display: "water",
      label: "water",
      spokenLabel: "water",
    });
  });
});
