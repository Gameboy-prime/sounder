import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "../../state";
import type { Settings } from "../../state";
import type { SettingsContext } from "./settings-model";
import { captureKey, completeCheck, navReduce } from "./settings-nav";
import type { NavInput, NavResult } from "./settings-nav";
import { INITIAL_VIEW, navItems, navTitle } from "./settings-views";
import type { SettingsView } from "./settings-views";

function ctx(
  settings: Partial<Settings> = {},
  usingSource: SettingsContext["usingSource"] = "keyboard",
): SettingsContext {
  return {
    settings: { ...DEFAULT_SETTINGS, ...settings },
    voices: [],
    speechAvailable: true,
    vibrationSupported: true,
    usingSource,
    systemTheme: "telegraph",
  };
}

/** Applies gestures in turn, carrying the stored changes forward as the controller would. */
function run(inputs: readonly NavInput[], start: SettingsView = INITIAL_VIEW, context = ctx()) {
  let view = start;
  let c = context;
  let last: NavResult = { view, effects: [] };
  for (const input of inputs) {
    last = navReduce(view, input, c);
    view = last.view;
    for (const effect of last.effects) {
      if (effect.type === "store") c = { ...c, settings: { ...c.settings, ...effect.change } };
    }
  }
  return { view, ctx: c, last };
}

const labels = (view: SettingsView, c: SettingsContext) => navItems(view, c).map((i) => i.label);

describe("Settings navigator", () => {
  it("lists the six groups and Back, with Input first", () => {
    expect(labels(INITIAL_VIEW, ctx())).toEqual([
      "Input",
      "Timing",
      "Voice",
      "Sound",
      "Display",
      "Data",
      "Back",
    ]);
  });

  it("a long hold in the group list leaves for Compose", () => {
    expect(run(["back"]).last.effects).toContainEqual({ type: "leave" });
  });

  it("choosing a theme stores it and returns to Display with Theme highlighted", () => {
    // Display, Theme, then High contrast.
    const { view, ctx: after } = run([
      "next",
      "next",
      "next",
      "next",
      "choose",
      "choose",
      "next",
      "choose",
    ]);
    expect(after.settings.theme).toBe("high-contrast");
    expect(view).toMatchObject({ kind: "group", group: "display", index: 0 });
  });

  it("a long hold in an Option_List changes nothing", () => {
    const { ctx: after, view } = run([
      "next",
      "next",
      "next",
      "next",
      "choose",
      "choose",
      "next",
      "back",
    ]);
    expect(after.settings.theme).toBeNull();
    expect(view).toMatchObject({ kind: "group", group: "display" });
  });

  it("will not turn off the switch that is being used, and says why", () => {
    const result = run(["choose", "choose"]).last;
    expect(result.effects).toContainEqual({
      type: "rejected",
      reason: "You are using this switch. Turn it off from another switch.",
    });
  });

  it("turning another source off waits for a hold from a switch that stays on", () => {
    // Input, then Screen key: a Switch_Check, not a change.
    const check = run(["choose", "next", "choose"]);
    expect(check.view.kind).toBe("switch-check");
    expect(check.ctx.settings.enabledSources).toContain("pointer");
    // A hold on Keep change from the pointer itself is refused; from the keyboard it is kept.
    const fromPointer = navReduce(check.view, "choose", { ...check.ctx, usingSource: "pointer" });
    expect(fromPointer.effects).toContainEqual({
      type: "rejected",
      reason: "Use a switch that stays on.",
    });
    const kept = navReduce(check.view, "choose", check.ctx);
    expect(kept.effects).toContainEqual({
      type: "store",
      change: { enabledSources: ["keyboard", "gamepad"] },
    });
  });

  it("refuses Enter as a switch key and keeps waiting for another key", () => {
    const capture = run(["choose", "next", "next", "next", "next", "choose"]);
    expect(capture.view.kind).toBe("key-capture");
    const refused = captureKey(capture.view, "Enter", capture.ctx);
    expect(refused.view.kind).toBe("key-capture");
    expect(navTitle(refused.view, capture.ctx)).toBe(
      "Enter is kept for the Stop alarm button. Choose another key.",
    );
    const accepted = captureKey(capture.view, "KeyK", capture.ctx);
    expect(accepted.view.kind).toBe("switch-check");
    expect(completeCheck(accepted.view, capture.ctx).effects).toContainEqual({
      type: "store",
      change: { keyboardKeys: { primary: "KeyK", dot: "KeyF", dash: "KeyJ" } },
    });
  });

  it("a confirmed unit opens a Timing_Check whose Undo puts the timing back", () => {
    // Timing, Unit, one step faster, confirm.
    const check = run(["next", "choose", "choose", "next", "choose"]);
    expect(check.view.kind).toBe("timing-check");
    expect(check.ctx.settings.timing.unitMs).toBe(200);
    const undo = navReduce(check.view, "back", check.ctx);
    expect(undo.effects).toContainEqual({ type: "timing-undo", previous: DEFAULT_SETTINGS.timing });
  });

  it("a letter pause change needs no Timing_Check", () => {
    const { view } = run(["next", "choose", "next", "next", "choose", "next", "choose"]);
    expect(view).toMatchObject({ kind: "group", group: "timing", index: 2 });
  });

  it("asks before clearing data, with Cancel first", () => {
    const confirm = run(["next", "next", "next", "next", "next", "choose", "choose"]);
    expect(labels(confirm.view, confirm.ctx)).toEqual(["Cancel", "Clear conversation log"]);
    expect(navReduce(confirm.view, "choose", confirm.ctx).effects).not.toContainEqual({
      type: "data",
      action: "clear-log",
    });
    const next = navReduce(confirm.view, "next", confirm.ctx).view;
    expect(navReduce(next, "choose", confirm.ctx).effects).toContainEqual({
      type: "data",
      action: "clear-log",
    });
  });

  it("hides Vibration where the device cannot vibrate", () => {
    const sound: SettingsView = { kind: "group", group: "sound", index: 0 };
    expect(labels(sound, ctx())).toContain("Vibration");
    expect(labels(sound, { ...ctx(), vibrationSupported: false })).not.toContain("Vibration");
  });
});
