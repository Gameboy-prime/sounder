import { describe, expect, it, vi } from "vitest";
import { buildMenuItems, coreMenuItems } from "./menu-registry";
import type { ComposeControllerActions, MenuItem } from "./menu-registry";
import { commandSequence } from "./tree-paths";

describe("core menu items", () => {
  it("are Space, Delete, Speak, Clear message, Close in that order", () => {
    expect(buildMenuItems(coreMenuItems).map((i) => i.label)).toEqual(["Space", "Delete", "Speak", "Clear message", "Close"]);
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
    expect(buildMenuItems([...coreMenuItems, phrases]).map((i) => i.id)).toEqual(["space", "delete", "speak", "phrases", "clear", "close"]);
  });
});
