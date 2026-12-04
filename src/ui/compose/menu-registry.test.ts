import { describe, expect, it, vi } from "vitest";
import {
  alarmMenuItems,
  buildMenuItems,
  coreMenuItems,
  moreMenuItems,
  phrasesMenuItems,
  vocabularyMenuItems,
} from "./menu-registry";
import type { ComposeControllerActions, MenuItem } from "./menu-registry";
import { commandSequence } from "./tree-paths";

describe("the More list", () => {
  const submenu = moreMenuItems[0]?.submenu ?? [];

  it("starts with How it works, before Learn, and lists Settings, Learn and About after it", () => {
    expect(buildMenuItems(submenu).map((i) => i.label)).toEqual([
      "How it works",
      "Settings",
      "Learn",
      "About",
    ]);
  });

  it("How it works asks the App for the tour", () => {
    const navigate = vi.fn();
    const actions = { navigate } as unknown as ComposeControllerActions;
    submenu.find((item) => item.id === "how-it-works")?.action(actions);
    expect(navigate).toHaveBeenCalledExactlyOnceWith("tour");
  });
});

describe("core menu items", () => {
  it("are Space, Delete, Speak, Clear message, Close in that order", () => {
    expect(buildMenuItems(coreMenuItems).map((i) => i.label)).toEqual([
      "Space",
      "Delete",
      "Speak",
      "Clear message",
      "Close",
    ]);
  });

  it("only Clear message asks for confirmation", () => {
    expect(coreMenuItems.filter((i) => i.confirm).map((i) => i.id)).toEqual(["clear"]);
  });

  it("carry command hints that exist in the engine table", () => {
    expect(coreMenuItems.find((i) => i.id === "space")?.commandHint).toBe("cmd:space");
    expect(commandSequence("cmd:space")).toEqual(["dot", "dot", "dash", "dash"]);
    expect(commandSequence("cmd:delete-char")).toEqual(["dot", "dash", "dot", "dash"]);
    expect(commandSequence("cmd:speak")).toHaveLength(5);
  });

  it("send the right command to the controller", () => {
    const actions: ComposeControllerActions = {
      applyCommand: vi.fn(),
      closeMenu: vi.fn(),
      acceptSuggestion: vi.fn(),
      clearLearnedWords: vi.fn(),
      navigate: vi.fn(),
      raiseAlarm: vi.fn(),
    };
    for (const item of coreMenuItems) item.action(actions);
    expect(actions.applyCommand).toHaveBeenCalledWith("cmd:space");
    expect(actions.applyCommand).toHaveBeenCalledWith("cmd:delete-char");
    expect(actions.applyCommand).toHaveBeenCalledWith("cmd:speak");
    expect(actions.applyCommand).toHaveBeenCalledWith("clear-confirmed");
    expect(actions.closeMenu).toHaveBeenCalledOnce();
  });

  it("inserts a later item at its order position", () => {
    const phrases: MenuItem = { id: "phrases", label: "Phrases", order: 35, action: () => {} };
    expect(buildMenuItems([...coreMenuItems, phrases]).map((i) => i.id)).toEqual([
      "space",
      "delete",
      "speak",
      "phrases",
      "clear",
      "close",
    ]);
  });
});

describe("Phrases and Alarm menu items", () => {
  const all = () =>
    buildMenuItems([
      ...coreMenuItems,
      ...vocabularyMenuItems,
      ...phrasesMenuItems,
      ...alarmMenuItems,
    ]);

  it("with every item group and no suggestions: Space, Delete, Speak, Phrases, Clear message, Clear learned words, Alarm, Close", () => {
    expect(all().map((i) => i.label)).toEqual([
      "Space",
      "Delete",
      "Speak",
      "Phrases",
      "Clear message",
      "Clear learned words",
      "Alarm",
      "Close",
    ]);
  });

  it("puts Phrases after Speak (30) and before Clear message (40), and Alarm just before Close", () => {
    const phrases = phrasesMenuItems.find((i) => i.id === "phrases");
    const alarm = alarmMenuItems.find((i) => i.id === "alarm");
    expect(phrasesMenuItems).toHaveLength(1);
    expect(alarmMenuItems).toHaveLength(1);
    expect(phrases).toMatchObject({ label: "Phrases", order: 35 });
    expect(phrases?.commandHint).toBeUndefined();
    expect(phrases?.confirm).toBeUndefined();
    expect(alarm).toMatchObject({ label: "Alarm", order: 900, commandHint: "cmd:alarm" });
    expect(alarm?.confirm).toBeUndefined();
    expect(commandSequence("cmd:alarm")).toEqual([
      "dot",
      "dot",
      "dot",
      "dash",
      "dash",
      "dash",
      "dot",
      "dot",
      "dot",
    ]);
    const labels = all().map((i) => i.label);
    expect(labels.indexOf("Alarm")).toBe(labels.length - 2);
  });

  it("ask the controller to navigate to phrases and to raise the alarm, and nothing else", () => {
    const actions: ComposeControllerActions = {
      applyCommand: vi.fn(),
      closeMenu: vi.fn(),
      acceptSuggestion: vi.fn(),
      clearLearnedWords: vi.fn(),
      navigate: vi.fn(),
      raiseAlarm: vi.fn(),
    };
    for (const item of phrasesMenuItems) item.action(actions);
    expect(actions.navigate).toHaveBeenCalledExactlyOnceWith("phrases");
    expect(actions.raiseAlarm).not.toHaveBeenCalled();
    for (const item of alarmMenuItems) item.action(actions);
    expect(actions.raiseAlarm).toHaveBeenCalledOnce();
    expect(actions.navigate).toHaveBeenCalledOnce();
    expect(actions.applyCommand).not.toHaveBeenCalled();
    expect(actions.closeMenu).not.toHaveBeenCalled();
  });
});
