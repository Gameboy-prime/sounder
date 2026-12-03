import { describe, expect, it } from "vitest";
import { DEFAULT_PHRASES } from "../../data";
import {
  ALREADY_FIRST,
  INITIAL_VIEW,
  RESTORE_TITLE,
  addReasonText,
  navItems,
  navReduce,
  navTitle,
} from "./phrases-nav";
import type { NavContext, NavEffect, PhrasesView } from "./phrases-nav";

const DEFAULTS: NavContext = { phrases: DEFAULT_PHRASES, message: "" };

function labels(view: PhrasesView, ctx: NavContext): string[] {
  return navItems(view, ctx).map((item) => item.label);
}

function announced(effects: readonly NavEffect[]): string[] {
  return effects.flatMap((e) => (e.type === "announce" ? [e.text] : []));
}

describe("phrases navigator: titles and items", () => {
  it("lists the phrases, then Add current message, Edit phrases and Back, titled Phrases", () => {
    expect(navTitle(INITIAL_VIEW, DEFAULTS)).toBe("Phrases");
    expect(labels(INITIAL_VIEW, DEFAULTS)).toEqual([
      ...DEFAULT_PHRASES,
      "Add current message",
      "Edit phrases",
      "Back",
    ]);
    expect(INITIAL_VIEW).toEqual({ kind: "list", index: 0 });
  });

  it("titles each view exactly", () => {
    expect(navTitle({ kind: "edit", index: 0 }, DEFAULTS)).toBe("Edit phrases");
    expect(navTitle({ kind: "actions", phrase: 2, index: 0 }, DEFAULTS)).toBe("Thank you");
    expect(navTitle({ kind: "confirm-delete", phrase: 2, index: 0 }, DEFAULTS)).toBe(
      'Delete "Thank you"?',
    );
    expect(navTitle({ kind: "confirm-restore", index: 0 }, DEFAULTS)).toBe(
      "Restore the default phrases? Phrases you added will be removed.",
    );
    expect(RESTORE_TITLE).toBe("Restore the default phrases? Phrases you added will be removed.");
  });

  it("lists the edit, actions and confirmation items", () => {
    expect(labels({ kind: "edit", index: 0 }, DEFAULTS)).toEqual([
      ...DEFAULT_PHRASES,
      "Restore defaults",
      "Back",
    ]);
    expect(labels({ kind: "actions", phrase: 1, index: 0 }, DEFAULTS)).toEqual([
      "Move up",
      "Delete",
      "Back",
    ]);
    expect(labels({ kind: "confirm-delete", phrase: 1, index: 0 }, DEFAULTS)).toEqual([
      "Cancel",
      "Delete",
    ]);
    expect(labels({ kind: "confirm-restore", index: 0 }, DEFAULTS)).toEqual([
      "Cancel",
      "Restore defaults",
    ]);
  });

  it("gives the exact reason texts for Add current message", () => {
    expect(addReasonText("empty")).toBe("Nothing to add. Write a message in Compose first.");
    expect(addReasonText("duplicate")).toBe("Already in your phrases.");
    expect(addReasonText("too-long")).toBe("Too long. A phrase can have up to 120 characters.");
    expect(addReasonText("full")).toBe("Your list is full. Delete a phrase first.");
    const add = navItems(INITIAL_VIEW, DEFAULTS).find(
      (item) => item.label === "Add current message",
    );
    expect(add?.unavailable).toBe("Nothing to add. Write a message in Compose first.");
    const ok = navItems(INITIAL_VIEW, { ...DEFAULTS, message: "Hi" }).find(
      (item) => item.label === "Add current message",
    );
    expect(ok?.unavailable).toBeUndefined();
  });

  it("marks Move up on the first phrase as Unavailable with the reason Already first.", () => {
    expect(navItems({ kind: "actions", phrase: 0, index: 0 }, DEFAULTS)[0]?.unavailable).toBe(
      "Already first.",
    );
    expect(
      navItems({ kind: "actions", phrase: 1, index: 0 }, DEFAULTS)[0]?.unavailable,
    ).toBeUndefined();
  });
});

describe("phrases navigator: announcements", () => {
  it('announces "Added. Hi" and highlights the new phrase', () => {
    const view: PhrasesView = { kind: "list", index: DEFAULT_PHRASES.length };
    const result = navReduce(view, "choose", { ...DEFAULTS, message: "Hi" });
    expect(result.phrases).toEqual([...DEFAULT_PHRASES, "Hi"]);
    expect(result.view).toEqual({ kind: "list", index: DEFAULT_PHRASES.length });
    expect(result.effects).toEqual([
      { type: "add", text: "Hi" },
      { type: "announce", text: "Added. Hi" },
    ]);
  });

  it("announces the normalised phrase when the Message has extra spaces", () => {
    const view: PhrasesView = { kind: "list", index: DEFAULT_PHRASES.length };
    const result = navReduce(view, "choose", { ...DEFAULTS, message: "  I  am   cold " });
    expect(result.phrases.at(-1)).toBe("I am cold");
    expect(announced(result.effects)).toEqual(["Added. I am cold"]);
  });

  it('announces "Moved up. 2 of 9" and stays on Move up for the same phrase', () => {
    const result = navReduce({ kind: "actions", phrase: 2, index: 0 }, "choose", DEFAULTS);
    expect(result.phrases.slice(0, 3)).toEqual(["Yes", "Thank you", "No"]);
    expect(result.view).toEqual({ kind: "actions", phrase: 1, index: 0 });
    expect(result.effects).toEqual([
      { type: "move-up", index: 2 },
      { type: "announce", text: "Moved up. 2 of 9" },
    ]);
  });

  it('rejects Move up on the first phrase with "Already first."', () => {
    const view: PhrasesView = { kind: "actions", phrase: 0, index: 0 };
    const result = navReduce(view, "choose", DEFAULTS);
    expect(result.view).toEqual(view);
    expect(result.phrases).toBe(DEFAULTS.phrases);
    expect(result.effects).toEqual([{ type: "rejected", reason: "Already first." }]);
    expect(ALREADY_FIRST).toBe("Already first.");
  });

  it('announces "Deleted. Hi" and highlights the item now in its place', () => {
    const ctx: NavContext = { phrases: ["Yes", "Hi", "No"], message: "" };
    const result = navReduce({ kind: "confirm-delete", phrase: 1, index: 1 }, "choose", ctx);
    expect(result.phrases).toEqual(["Yes", "No"]);
    expect(result.view).toEqual({ kind: "edit", index: 1 });
    expect(navItems(result.view, { ...ctx, phrases: result.phrases })[1]?.label).toBe("No");
    expect(result.effects).toEqual([
      { type: "delete", index: 1 },
      { type: "announce", text: "Deleted. Hi" },
    ]);
  });

  it("highlights Restore defaults after deleting the last phrase", () => {
    const ctx: NavContext = { phrases: ["Yes", "Hi"], message: "" };
    const result = navReduce({ kind: "confirm-delete", phrase: 1, index: 1 }, "choose", ctx);
    expect(result.phrases).toEqual(["Yes"]);
    expect(result.view).toEqual({ kind: "edit", index: 1 });
    expect(navItems(result.view, { ...ctx, phrases: result.phrases })[1]?.label).toBe(
      "Restore defaults",
    );
  });

  it("highlights Restore defaults after deleting the only phrase", () => {
    const ctx: NavContext = { phrases: ["Hi"], message: "" };
    const result = navReduce({ kind: "confirm-delete", phrase: 0, index: 1 }, "choose", ctx);
    expect(result.phrases).toEqual([]);
    expect(result.view).toEqual({ kind: "edit", index: 0 });
    expect(labels(result.view, { ...ctx, phrases: [] })).toEqual(["Restore defaults", "Back"]);
  });

  it('announces "Default phrases restored" and highlights the first item', () => {
    const ctx: NavContext = { phrases: ["Hi"], message: "" };
    const result = navReduce({ kind: "confirm-restore", index: 1 }, "choose", ctx);
    expect(result.phrases).toEqual(DEFAULT_PHRASES);
    expect(result.view).toEqual({ kind: "edit", index: 0 });
    expect(result.effects).toEqual([
      { type: "restore" },
      { type: "announce", text: "Default phrases restored" },
    ]);
  });

  it("announces the title and highlighted item when a view opens", () => {
    expect(announced(navReduce({ kind: "list", index: 10 }, "choose", DEFAULTS).effects)).toEqual([
      "Edit phrases. Yes",
    ]);
    expect(announced(navReduce({ kind: "edit", index: 1 }, "choose", DEFAULTS).effects)).toEqual([
      "No. Move up",
    ]);
    expect(announced(navReduce({ kind: "edit", index: 0 }, "choose", DEFAULTS).effects)).toEqual([
      "Yes. Move up. Unavailable. Already first.",
    ]);
    expect(
      announced(navReduce({ kind: "actions", phrase: 1, index: 1 }, "choose", DEFAULTS).effects),
    ).toEqual(['Delete "No"? Cancel']);
    expect(announced(navReduce({ kind: "edit", index: 9 }, "choose", DEFAULTS).effects)).toEqual([
      "Restore the default phrases? Phrases you added will be removed. Cancel",
    ]);
  });

  it("announces the label and the reason on next", () => {
    const toAdd = navReduce({ kind: "list", index: 8 }, "next", DEFAULTS);
    expect(toAdd.view).toEqual({ kind: "list", index: 9 });
    expect(announced(toAdd.effects)).toEqual([
      "Add current message. Unavailable. Nothing to add. Write a message in Compose first.",
    ]);
    expect(announced(navReduce({ kind: "list", index: 0 }, "next", DEFAULTS).effects)).toEqual([
      "No",
    ]);
  });
});

describe("phrases navigator: adding from an empty list", () => {
  const empty: NavContext = { phrases: [], message: "I am cold" };

  it("lists only the three actions and adds the first phrase", () => {
    expect(labels(INITIAL_VIEW, empty)).toEqual(["Add current message", "Edit phrases", "Back"]);
    const result = navReduce(INITIAL_VIEW, "choose", empty);
    expect(result.phrases).toEqual(["I am cold"]);
    expect(result.view).toEqual({ kind: "list", index: 0 });
    expect(navItems(result.view, { ...empty, phrases: result.phrases })[0]?.label).toBe(
      "I am cold",
    );
    expect(announced(result.effects)).toEqual(["Added. I am cold"]);
  });

  it("rejects an empty Message with its reason and leaves everything unchanged", () => {
    const ctx: NavContext = { phrases: [], message: "   " };
    const result = navReduce(INITIAL_VIEW, "choose", ctx);
    expect(result.view).toEqual(INITIAL_VIEW);
    expect(result.phrases).toBe(ctx.phrases);
    expect(result.effects).toEqual([
      { type: "rejected", reason: "Nothing to add. Write a message in Compose first." },
    ]);
  });
});

describe("phrases navigator: speaking and leaving", () => {
  it("speaks the highlighted phrase in the list view and stays on it", () => {
    const view: PhrasesView = { kind: "list", index: 2 };
    const result = navReduce(view, "choose", DEFAULTS);
    expect(result.view).toEqual(view);
    expect(result.phrases).toBe(DEFAULTS.phrases);
    expect(result.effects).toEqual([{ type: "speak", text: "Thank you" }]);
  });

  it("leaves on a long hold or on Back in the list view", () => {
    expect(navReduce(INITIAL_VIEW, "back", DEFAULTS).effects).toEqual([{ type: "leave" }]);
    expect(navReduce({ kind: "list", index: 11 }, "choose", DEFAULTS).effects).toEqual([
      { type: "leave" },
    ]);
  });

  it("goes back one level from each view", () => {
    expect(navReduce({ kind: "edit", index: 3 }, "back", DEFAULTS).view).toEqual({
      kind: "list",
      index: 10,
    });
    expect(navReduce({ kind: "actions", phrase: 3, index: 2 }, "back", DEFAULTS).view).toEqual({
      kind: "edit",
      index: 3,
    });
    expect(
      navReduce({ kind: "confirm-delete", phrase: 3, index: 1 }, "back", DEFAULTS).view,
    ).toEqual({
      kind: "actions",
      phrase: 3,
      index: 1,
    });
    expect(navReduce({ kind: "confirm-restore", index: 1 }, "back", DEFAULTS).view).toEqual({
      kind: "edit",
      index: 9,
    });
    expect(navReduce({ kind: "confirm-restore", index: 0 }, "choose", DEFAULTS).view).toEqual({
      kind: "edit",
      index: 9,
    });
  });
});
