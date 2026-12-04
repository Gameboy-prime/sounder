import { describe, expect, it } from "vitest";
import type { ComposerInput } from "../../compose";
import { createComposeActions } from "./compose-actions";
import type { ComposeActionsDeps } from "./compose-actions";
import type { SuggestionTracker } from "./suggestion-tracker";

function actionsRig(options: { fits?: boolean } = {}) {
  const inputs: ComposerInput[] = [];
  const calls: string[] = [];
  const tracker: SuggestionTracker = {
    views: () => [],
    nextAnnouncement: () => null,
    stillFits: () => options.fits ?? true,
  };
  const deps: ComposeActionsDeps = {
    applyToComposer: (input) => void inputs.push(input),
    message: () => "Wa",
    clock: { now: () => 5000 },
    tracker,
    suggestions: { clearLearned: () => void calls.push("clearLearned") },
    showLearnedCleared: () => void calls.push("notice"),
    raiseAlarm: () => void calls.push("alarm"),
  };
  return { actions: createComposeActions(deps), inputs, calls };
}

describe("compose actions", () => {
  it("a command changes the composer and leaves the usual closing words", () => {
    const { actions, inputs } = actionsRig();
    expect(actions.applyCommand("cmd:space")).toEqual({ type: "none" });
    expect(inputs).toEqual([{ type: "menu-command", command: "cmd:space", timestamp: 5000 }]);
  });

  it("a suggestion that still fits is accepted into the message", () => {
    const { actions, inputs } = actionsRig({ fits: true });
    expect(actions.acceptSuggestion({ kind: "completion", text: "water" })).toEqual({
      type: "none",
    });
    expect(inputs).toEqual([{ type: "accept-suggestion", text: "water", timestamp: 5000 }]);
  });

  it("a stale suggestion leaves the message alone and says so", () => {
    const { actions, inputs } = actionsRig({ fits: false });
    expect(actions.acceptSuggestion({ kind: "completion", text: "water" })).toEqual({
      type: "announce",
      text: "That suggestion no longer fits. Menu closed.",
    });
    expect(inputs).toEqual([]);
  });

  it("clearing learned words forgets them, shows the notice and says so", () => {
    const { actions, calls } = actionsRig();
    expect(actions.clearLearnedWords()).toEqual({
      type: "announce",
      text: "Learned words cleared. Menu closed.",
    });
    expect(calls).toEqual(["clearLearned", "notice"]);
  });

  it("asking for another screen returns where to go once the menu has closed", () => {
    const { actions } = actionsRig();
    expect(actions.navigate("phrases")).toEqual({ type: "navigate", target: "phrases" });
  });

  it("the Alarm item raises the alarm at once", () => {
    const { actions, calls } = actionsRig();
    expect(actions.raiseAlarm()).toEqual({ type: "none" });
    expect(calls).toEqual(["alarm"]);
  });
});
