import { describe, expect, it } from "vitest";
import { DEFAULT_PHRASES } from "../../data";
import {
  ALREADY_FIRST,
  INITIAL_PHRASES_VIEW,
  RESTORE_TITLE,
  addReasonText,
  navItems,
  phrasesNavReduce,
  navTitle,
  unavailableNotes,
} from "./phrases-nav";
import type { PhrasesNavContext, PhrasesNavEffect, PhrasesView } from "./phrases-nav";

const DEFAULTS: PhrasesNavContext = { phrases: DEFAULT_PHRASES, message: "" };
/** The same phrases with a Message to add, so Add current message can be chosen. */
const WITH_MESSAGE: PhrasesNavContext = { phrases: DEFAULT_PHRASES, message: "Hi" };

function labels(view: PhrasesView, context: PhrasesNavContext): string[] {
  return navItems(view, context).map((item) => item.label);
}

function announced(effects: readonly PhrasesNavEffect[]): string[] {
  return effects.flatMap((e) => (e.type === "announce" ? [e.text] : []));
}

describe("phrases navigator: titles and items", () => {
  it("lists the phrases, then Add current message, Edit phrases and Back, titled Phrases", () => {
    expect(navTitle(INITIAL_PHRASES_VIEW, WITH_MESSAGE)).toBe("Phrases");
    expect(labels(INITIAL_PHRASES_VIEW, WITH_MESSAGE)).toEqual([
      ...DEFAULT_PHRASES,
      "Add current message",
      "Edit phrases",
      "Back",
    ]);
    expect(INITIAL_PHRASES_VIEW).toEqual({ kind: "list", index: 0 });
  });

  it("leaves Add current message out of the list when there is nothing to add", () => {
    expect(labels(INITIAL_PHRASES_VIEW, DEFAULTS)).toEqual([
      ...DEFAULT_PHRASES,
      "Edit phrases",
      "Back",
    ]);
  });

  it("titles each view exactly", () => {
    expect(navTitle({ kind: "edit", index: 0 }, DEFAULTS)).toBe("Edit phrases");
    expect(navTitle({ kind: "actions", phrase: 2, index: 0 }, DEFAULTS)).toBe("Thank you");
    expect(navTitle({ kind: "confirm-delete", phrase: 2, index: 0 }, DEFAULTS)).toBe(
      'Delete "Thank you"?',
    );
    expect(navTitle({ kind: "confirm-restore", index: 0 }, DEFAULTS)).toBe(
      "Restore the default phrases? Phrases you added will be deleted.",
    );
    expect(RESTORE_TITLE).toBe("Restore the default phrases? Phrases you added will be deleted.");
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
  });

  it("says why Add current message is missing, and says nothing when it is there", () => {
    expect(unavailableNotes(INITIAL_PHRASES_VIEW, DEFAULTS)).toEqual([
      "Add current message is not available. Nothing to add. Write a message in Compose first.",
    ]);
    expect(
      unavailableNotes(INITIAL_PHRASES_VIEW, { ...DEFAULTS, message: DEFAULT_PHRASES[0] ?? "" }),
    ).toEqual(["Add current message is not available. Already in your phrases."]);
    expect(unavailableNotes(INITIAL_PHRASES_VIEW, WITH_MESSAGE)).toEqual([]);
  });

  it("leaves Move up out for the first phrase, with the reason Already first.", () => {
    const first: PhrasesView = { kind: "actions", phrase: 0, index: 0 };
    expect(labels(first, DEFAULTS)).toEqual(["Delete", "Back"]);
    expect(unavailableNotes(first, DEFAULTS)).toEqual(["Move up is not available. Already first."]);
    expect(ALREADY_FIRST).toBe("Already first.");
    expect(unavailableNotes({ kind: "actions", phrase: 1, index: 0 }, DEFAULTS)).toEqual([]);
  });

  it("no item that is left out ever takes the highlight", () => {
    const first: PhrasesView = { kind: "actions", phrase: 0, index: 0 };
    // The first highlighted item is Delete, and choosing it asks first.
    expect(phrasesNavReduce(first, "choose", DEFAULTS).view).toEqual({
      kind: "confirm-delete",
      phrase: 0,
      index: 0,
    });
    const toEdit = phrasesNavReduce(
      { kind: "list", index: DEFAULT_PHRASES.length - 1 },
      "next",
      DEFAULTS,
    );
    expect(announced(toEdit.effects)).toEqual(["Edit phrases"]);
  });
});

describe("phrases navigator: announcements", () => {
  it('announces "Added. Hi" and highlights the new phrase', () => {
    const view: PhrasesView = { kind: "list", index: DEFAULT_PHRASES.length };
    const result = phrasesNavReduce(view, "choose", { ...DEFAULTS, message: "Hi" });
    expect(result.phrases).toEqual([...DEFAULT_PHRASES, "Hi"]);
    expect(result.view).toEqual({ kind: "list", index: DEFAULT_PHRASES.length });
    expect(result.effects).toEqual([
      { type: "add", text: "Hi" },
      { type: "announce", text: "Added. Hi" },
    ]);
  });

  it("announces the normalised phrase when the Message has extra spaces", () => {
    const view: PhrasesView = { kind: "list", index: DEFAULT_PHRASES.length };
    const result = phrasesNavReduce(view, "choose", { ...DEFAULTS, message: "  I  am   cold " });
    expect(result.phrases.at(-1)).toBe("I am cold");
    expect(announced(result.effects)).toEqual(["Added. I am cold"]);
  });

  it('announces "Moved up. 2 of 9" and stays on Move up for the same phrase', () => {
    const result = phrasesNavReduce({ kind: "actions", phrase: 2, index: 0 }, "choose", DEFAULTS);
    expect(result.phrases.slice(0, 3)).toEqual(["Yes", "Thank you", "No"]);
    expect(result.view).toEqual({ kind: "actions", phrase: 1, index: 0 });
    expect(result.effects).toEqual([
      { type: "move-up", index: 2 },
      { type: "announce", text: "Moved up. 2 of 9" },
    ]);
  });

  it('announces "Deleted. Hi" and highlights the item now in its place', () => {
    const context: PhrasesNavContext = { phrases: ["Yes", "Hi", "No"], message: "" };
    const result = phrasesNavReduce(
      { kind: "confirm-delete", phrase: 1, index: 1 },
      "choose",
      context,
    );
    expect(result.phrases).toEqual(["Yes", "No"]);
    expect(result.view).toEqual({ kind: "edit", index: 1 });
    expect(navItems(result.view, { ...context, phrases: result.phrases })[1]?.label).toBe("No");
    expect(result.effects).toEqual([
      { type: "delete", index: 1 },
      { type: "announce", text: "Deleted. Hi" },
    ]);
  });

  it("highlights Restore defaults after deleting the last phrase", () => {
    const context: PhrasesNavContext = { phrases: ["Yes", "Hi"], message: "" };
    const result = phrasesNavReduce(
      { kind: "confirm-delete", phrase: 1, index: 1 },
      "choose",
      context,
    );
    expect(result.phrases).toEqual(["Yes"]);
    expect(result.view).toEqual({ kind: "edit", index: 1 });
    expect(navItems(result.view, { ...context, phrases: result.phrases })[1]?.label).toBe(
      "Restore defaults",
    );
  });

  it("highlights Restore defaults after deleting the only phrase", () => {
    const context: PhrasesNavContext = { phrases: ["Hi"], message: "" };
    const result = phrasesNavReduce(
      { kind: "confirm-delete", phrase: 0, index: 1 },
      "choose",
      context,
    );
    expect(result.phrases).toEqual([]);
    expect(result.view).toEqual({ kind: "edit", index: 0 });
    expect(labels(result.view, { ...context, phrases: [] })).toEqual(["Restore defaults", "Back"]);
  });

  it('announces "Default phrases restored" and highlights the first item', () => {
    const context: PhrasesNavContext = { phrases: ["Hi"], message: "" };
    const result = phrasesNavReduce({ kind: "confirm-restore", index: 1 }, "choose", context);
    expect(result.phrases).toEqual(DEFAULT_PHRASES);
    expect(result.view).toEqual({ kind: "edit", index: 0 });
    expect(result.effects).toEqual([
      { type: "restore" },
      { type: "announce", text: "Default phrases restored" },
    ]);
  });

  it("announces the title and highlighted item when a view opens", () => {
    expect(
      announced(phrasesNavReduce({ kind: "list", index: 9 }, "choose", DEFAULTS).effects),
    ).toEqual(["Edit phrases. Yes"]);
    expect(
      announced(phrasesNavReduce({ kind: "edit", index: 1 }, "choose", DEFAULTS).effects),
    ).toEqual(["No. Move up"]);
    expect(
      announced(phrasesNavReduce({ kind: "edit", index: 0 }, "choose", DEFAULTS).effects),
    ).toEqual(["Yes. Delete"]);
    expect(
      announced(
        phrasesNavReduce({ kind: "actions", phrase: 1, index: 1 }, "choose", DEFAULTS).effects,
      ),
    ).toEqual(['Delete "No"? Cancel']);
    expect(
      announced(phrasesNavReduce({ kind: "edit", index: 9 }, "choose", DEFAULTS).effects),
    ).toEqual(["Restore the default phrases? Phrases you added will be deleted. Cancel"]);
  });

  it("announces the label on next", () => {
    const toAdd = phrasesNavReduce({ kind: "list", index: 8 }, "next", WITH_MESSAGE);
    expect(toAdd.view).toEqual({ kind: "list", index: 9 });
    expect(announced(toAdd.effects)).toEqual(["Add current message"]);
    expect(
      announced(phrasesNavReduce({ kind: "list", index: 0 }, "next", DEFAULTS).effects),
    ).toEqual(["No"]);
  });
});

describe("phrases navigator: adding from an empty list", () => {
  const empty: PhrasesNavContext = { phrases: [], message: "I am cold" };

  it("lists only the three actions and adds the first phrase", () => {
    expect(labels(INITIAL_PHRASES_VIEW, empty)).toEqual([
      "Add current message",
      "Edit phrases",
      "Back",
    ]);
    const result = phrasesNavReduce(INITIAL_PHRASES_VIEW, "choose", empty);
    expect(result.phrases).toEqual(["I am cold"]);
    expect(result.view).toEqual({ kind: "list", index: 0 });
    expect(navItems(result.view, { ...empty, phrases: result.phrases })[0]?.label).toBe(
      "I am cold",
    );
    expect(announced(result.effects)).toEqual(["Added. I am cold"]);
  });

  it("leaves Add out for an empty Message, so the first item is Edit phrases", () => {
    const context: PhrasesNavContext = { phrases: [], message: "   " };
    expect(labels(INITIAL_PHRASES_VIEW, context)).toEqual(["Edit phrases", "Back"]);
    expect(unavailableNotes(INITIAL_PHRASES_VIEW, context)).toEqual([
      "Add current message is not available. Nothing to add. Write a message in Compose first.",
    ]);
  });
});

describe("phrases navigator: speaking and leaving", () => {
  it("speaks the highlighted phrase in the list view and stays on it", () => {
    const view: PhrasesView = { kind: "list", index: 2 };
    const result = phrasesNavReduce(view, "choose", DEFAULTS);
    expect(result.view).toEqual(view);
    expect(result.phrases).toBe(DEFAULTS.phrases);
    expect(result.effects).toEqual([{ type: "speak", text: "Thank you" }]);
  });

  it("leaves on a long hold or on Back in the list view", () => {
    expect(phrasesNavReduce(INITIAL_PHRASES_VIEW, "back", DEFAULTS).effects).toEqual([
      { type: "leave" },
    ]);
    expect(phrasesNavReduce({ kind: "list", index: 10 }, "choose", DEFAULTS).effects).toEqual([
      { type: "leave" },
    ]);
  });

  it("goes back one level from each view", () => {
    expect(phrasesNavReduce({ kind: "edit", index: 3 }, "back", DEFAULTS).view).toEqual({
      kind: "list",
      index: 9,
    });
    expect(phrasesNavReduce({ kind: "edit", index: 3 }, "back", WITH_MESSAGE).view).toEqual({
      kind: "list",
      index: 10,
    });
    expect(
      phrasesNavReduce({ kind: "actions", phrase: 3, index: 2 }, "back", DEFAULTS).view,
    ).toEqual({
      kind: "edit",
      index: 3,
    });
    expect(
      phrasesNavReduce({ kind: "confirm-delete", phrase: 3, index: 1 }, "back", DEFAULTS).view,
    ).toEqual({
      kind: "actions",
      phrase: 3,
      index: 1,
    });
    expect(phrasesNavReduce({ kind: "confirm-restore", index: 1 }, "back", DEFAULTS).view).toEqual({
      kind: "edit",
      index: 9,
    });
    expect(
      phrasesNavReduce({ kind: "confirm-restore", index: 0 }, "choose", DEFAULTS).view,
    ).toEqual({
      kind: "edit",
      index: 9,
    });
  });
});
