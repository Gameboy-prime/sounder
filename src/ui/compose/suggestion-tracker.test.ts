import { describe, expect, it } from "vitest";
import type { Suggestion } from "../../compose";
import type { SuggestionService } from "./suggestion-service";
import { createSuggestionTracker } from "./suggestion-tracker";

/** A service that suggests from a fixed table, returning the same array for the same message. */
function tableService(table: Record<string, readonly Suggestion[]>): SuggestionService {
  const none: readonly Suggestion[] = [];
  return {
    load: () => undefined,
    status: () => "ready",
    compute: (message) => table[message] ?? none,
    learn: () => undefined,
    clearLearned: () => undefined,
    subscribe: () => () => undefined,
  };
}

const WA: readonly Suggestion[] = [
  { kind: "completion", text: "water" },
  { kind: "completion", text: "want" },
];

describe("suggestion tracker", () => {
  it("gives the screen the same suggestions array while the message and list stay the same", () => {
    const tracker = createSuggestionTracker(tableService({ Wa: WA }));
    const first = tracker.views("Wa");
    expect(first.map((view) => view.label)).toEqual(["Water", "Want"]);
    expect(tracker.views("Wa")).toBe(first);
  });

  it("announces a list once, and again only when it changes", () => {
    const tracker = createSuggestionTracker(tableService({ Wa: WA, Wan: WA.slice(1) }));
    expect(tracker.nextAnnouncement("Wa")).toBe("Suggestions: Water, Want");
    expect(tracker.nextAnnouncement("Wa")).toBeNull();
    expect(tracker.nextAnnouncement("Wan")).toBe("Suggestions: Want");
  });

  it("never announces an empty list", () => {
    const tracker = createSuggestionTracker(tableService({}));
    expect(tracker.nextAnnouncement("Q")).toBeNull();
  });

  it("with no suggestion service shows nothing and announces nothing", () => {
    const tracker = createSuggestionTracker();
    expect(tracker.views("Wa")).toEqual([]);
    expect(tracker.nextAnnouncement("Wa")).toBeNull();
    expect(tracker.stillFits({ kind: "completion", text: "water" }, "Wa")).toBe(false);
  });

  it("treats a frozen suggestion as fitting only while kind, text and replacement all match", () => {
    const tracker = createSuggestionTracker(tableService({ Wa: WA }));
    expect(tracker.stillFits({ kind: "completion", text: "WATER" }, "Wa")).toBe(true);
    expect(tracker.stillFits({ kind: "expansion", text: "water" }, "Wa")).toBe(false);
    expect(
      tracker.stillFits({ kind: "completion", text: "water", replaces: "finished-word" }, "Wa"),
    ).toBe(false);
    expect(tracker.stillFits({ kind: "completion", text: "water" }, "Wo")).toBe(false);
  });
});
