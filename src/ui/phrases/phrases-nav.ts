/**
 * Phrases navigator: the views of the Phrases screen as a pure reducer.
 * Kept in one file over 300 lines so every transition of the screen can be read in one place.
 *
 * Views and their scan lists (one-switch.md: tap next, hold choose, long hold back):
 *
 *   list             each phrase, "Add current message", "Edit phrases", "Back"   (title "Phrases")
 *   edit             each phrase, "Restore defaults", "Back"                       (title "Edit phrases")
 *   actions          "Move up", "Delete", "Back"                                   (title: the phrase)
 *   confirm-delete   "Cancel", "Delete"                                            (title: Delete "the phrase"?)
 *   confirm-restore  "Cancel", "Restore defaults"                                  (title: Restore the default phrases? ...)
 *
 * Every list ends with Back, and each confirmation starts with Cancel. An item that cannot be
 * chosen ("Add current message" with nothing to add, "Move up" on the first phrase) is left out
 * of the list, so every highlighted item can be chosen; `unavailableNotes` says why for a
 * screen reader. `back` (a long hold)
 * goes up one level: confirm-delete → actions at Delete, confirm-restore → edit at Restore
 * defaults, actions → edit at the same phrase, edit → list at Edit phrases, list → leave.
 *
 * The reducer computes the phrase list after its effects with the phrase operations, and the
 * controller applies the same operation to the store, so both agree. Every index is clamped
 * with the engine's `updateListLength` before use, so a list that changed underneath can never
 * leave the highlight out of range.
 *
 * Pure: no React, no DOM, no clock, no store.
 */

import { scanReduce, updateListLength } from "../../engine";
import {
  addPhrase,
  addRejection,
  deletePhrase,
  movePhraseUp,
  restoreDefaultPhrases,
} from "../../state";
import type { AddRejection, PhraseList } from "../../state";
import type { ScanItemView } from "../shared/ScanList";
import { UI_WORDS } from "../shared/ui-words";

export type PhrasesView =
  | { readonly kind: "list"; readonly index: number }
  | { readonly kind: "edit"; readonly index: number }
  | { readonly kind: "actions"; readonly phrase: number; readonly index: number }
  | { readonly kind: "confirm-delete"; readonly phrase: number; readonly index: number }
  | { readonly kind: "confirm-restore"; readonly index: number };

export interface PhrasesNavContext {
  readonly phrases: PhraseList;
  /** The Compose Message, for Add current message. */
  readonly message: string;
}

export type PhrasesNavEffect =
  | { readonly type: "speak"; readonly text: string }
  | { readonly type: "add"; readonly text: string }
  | { readonly type: "move-up"; readonly index: number }
  | { readonly type: "delete"; readonly index: number }
  | { readonly type: "restore" }
  | { readonly type: "leave" }
  | { readonly type: "rejected"; readonly reason: string }
  | { readonly type: "announce"; readonly text: string };

export interface PhrasesNavResult {
  readonly view: PhrasesView;
  /** The list after the effects; the same object as context.phrases when nothing changed. */
  readonly phrases: PhraseList;
  readonly effects: readonly PhrasesNavEffect[];
}

export type PhrasesNavInput = "next" | "choose" | "back";

export const INITIAL_PHRASES_VIEW: PhrasesView = { kind: "list", index: 0 };

const PHRASES_TITLE = "Phrases";
const EDIT_TITLE = "Edit phrases";
export const RESTORE_TITLE = "Restore the default phrases? Phrases you added will be deleted.";
export const ALREADY_FIRST = "Already first.";

const LABELS = {
  add: "Add current message",
  edit: "Edit phrases",
  back: UI_WORDS.back,
  restore: "Restore defaults",
  moveUp: "Move up",
  delete: "Delete",
  cancel: UI_WORDS.cancel,
} as const;

const ADD_REASONS: Readonly<Record<AddRejection, string>> = {
  empty: "Nothing to add. Write a message in Compose first.",
  duplicate: "Already in your phrases.",
  "too-long": "Too long. A phrase can have up to 120 characters.",
  full: "Your list is full. Delete a phrase first.",
};

/** The visible reason for an unavailable Add current message. */
export function addReasonText(reason: AddRejection): string {
  return ADD_REASONS[reason];
}

/** Title of the delete confirmation, with the phrase quoted. */
function deleteTitle(phrase: string): string {
  return `Delete "${phrase}"?`;
}

function phraseItems(phrases: PhraseList): ScanItemView[] {
  return phrases.map((text, i) => ({ id: `phrase-${i}`, label: text, kind: "phrase" as const }));
}

/** Whether Add current message can be chosen now: an item that cannot is not in the list. */
function canAdd(context: PhrasesNavContext): boolean {
  return addRejection(context.phrases, context.message) === null;
}

/** The first phrase has nothing above it, so its actions list has no Move up. */
function canMoveUp(phrase: number): boolean {
  return phrase > 0;
}

/**
 * The items left out of a view because they cannot be chosen, each with its reason. They are
 * not in the scan order, so every highlighted item can be chosen; a screen reader still finds
 * why one is missing.
 */
export function unavailableNotes(view: PhrasesView, context: PhrasesNavContext): readonly string[] {
  const valid = normaliseView(view, context);
  if (valid.kind === "list") {
    const reason = addRejection(context.phrases, context.message);
    return reason === null ? [] : [`${LABELS.add} is not available. ${addReasonText(reason)}`];
  }
  if (valid.kind === "actions" && !canMoveUp(valid.phrase)) {
    return [`${LABELS.moveUp} is not available. ${ALREADY_FIRST}`];
  }
  return [];
}

/**
 * The view with its phrase and index made valid for the current context. A phrase view whose
 * phrase no longer exists falls back to the edit view.
 */
export function normaliseView(view: PhrasesView, context: PhrasesNavContext): PhrasesView {
  const count = context.phrases.length;
  let current: PhrasesView = view;
  if (current.kind === "actions" || current.kind === "confirm-delete") {
    if (count === 0) {
      current = { kind: "edit", index: 0 };
    } else {
      const phrase = Number.isInteger(current.phrase)
        ? Math.min(Math.max(current.phrase, 0), count - 1)
        : 0;
      if (phrase !== current.phrase) current = { ...current, phrase };
    }
  }
  const length = itemsFor(current, context).length;
  const raw = Number.isInteger(current.index) && current.index >= 0 ? current.index : 0;
  const index = updateListLength({ listLength: length, index: raw }, length).index;
  return index === current.index ? current : { ...current, index };
}

function itemsFor(view: PhrasesView, context: PhrasesNavContext): readonly ScanItemView[] {
  switch (view.kind) {
    case "list":
      return [
        ...phraseItems(context.phrases),
        ...(canAdd(context) ? [{ id: "add", label: LABELS.add, kind: "action" as const }] : []),
        { id: "edit", label: LABELS.edit, kind: "action" },
        { id: "back", label: LABELS.back, kind: "back" },
      ];
    case "edit":
      return [
        ...phraseItems(context.phrases),
        { id: "restore", label: LABELS.restore, kind: "action" },
        { id: "back", label: LABELS.back, kind: "back" },
      ];
    case "actions":
      return [
        ...(canMoveUp(view.phrase)
          ? [{ id: "move-up", label: LABELS.moveUp, kind: "action" as const }]
          : []),
        { id: "delete", label: LABELS.delete, kind: "action" },
        { id: "back", label: LABELS.back, kind: "back" },
      ];
    case "confirm-delete":
      return [
        { id: "cancel", label: LABELS.cancel, kind: "cancel" },
        { id: "confirm", label: LABELS.delete, kind: "confirm" },
      ];
    case "confirm-restore":
      return [
        { id: "cancel", label: LABELS.cancel, kind: "cancel" },
        { id: "confirm", label: LABELS.restore, kind: "confirm" },
      ];
  }
}

/** The scan items of a view, in scan order. */
export function navItems(view: PhrasesView, context: PhrasesNavContext): readonly ScanItemView[] {
  return itemsFor(normaliseView(view, context), context);
}

/** The visible title of a view. */
export function navTitle(view: PhrasesView, context: PhrasesNavContext): string {
  const valid = normaliseView(view, context);
  switch (valid.kind) {
    case "list":
      return PHRASES_TITLE;
    case "edit":
      return EDIT_TITLE;
    case "actions":
      return context.phrases[valid.phrase] ?? EDIT_TITLE;
    case "confirm-delete":
      return deleteTitle(context.phrases[valid.phrase] ?? "");
    case "confirm-restore":
      return RESTORE_TITLE;
  }
}

/** Joins two sentences: a full stop is added only when the first does not end in one. */
function join(first: string, second: string): string {
  return /[.?!]$/.test(first) ? `${first} ${second}` : `${first}. ${second}`;
}

/** What is announced for a highlighted item: its label. */
export function itemAnnouncement(item: ScanItemView | undefined): string {
  return item?.label ?? "";
}

/** The title of a view followed by its highlighted item. */
function viewAnnouncement(view: PhrasesView, context: PhrasesNavContext): string {
  const valid = normaliseView(view, context);
  return join(navTitle(valid, context), itemAnnouncement(itemsFor(valid, context)[valid.index]));
}

/** Moves to `view` and announces its title and highlighted item. */
function enter(
  view: PhrasesView,
  context: PhrasesNavContext,
  effects: readonly PhrasesNavEffect[] = [],
): PhrasesNavResult {
  const valid = normaliseView(view, context);
  return {
    view: valid,
    phrases: context.phrases,
    effects: [...effects, { type: "announce", text: viewAnnouncement(valid, context) }],
  };
}

/** One level up (a long hold, or Back or Cancel chosen). */
function back(view: PhrasesView, context: PhrasesNavContext): PhrasesNavResult {
  switch (view.kind) {
    case "list":
      return { view, phrases: context.phrases, effects: [{ type: "leave" }] };
    case "edit":
      return enter(
        { kind: "list", index: context.phrases.length + (canAdd(context) ? 1 : 0) },
        context,
      );
    case "actions":
      return enter({ kind: "edit", index: view.phrase }, context);
    case "confirm-delete":
      // Back to Delete, which is second unless Move up is left out.
      return enter(
        { kind: "actions", phrase: view.phrase, index: canMoveUp(view.phrase) ? 1 : 0 },
        context,
      );
    case "confirm-restore":
      return enter({ kind: "edit", index: context.phrases.length }, context);
  }
}

function rejected(view: PhrasesView, context: PhrasesNavContext, reason: string): PhrasesNavResult {
  return { view, phrases: context.phrases, effects: [{ type: "rejected", reason }] };
}

function choose(view: PhrasesView, context: PhrasesNavContext): PhrasesNavResult {
  const items = itemsFor(view, context);
  const item = items[view.index];
  const count = context.phrases.length;
  if (!item) return { view, phrases: context.phrases, effects: [] };
  if (item.id === "back" || item.id === "cancel") return back(view, context);

  switch (view.kind) {
    case "list": {
      if (view.index < count) {
        return {
          view,
          phrases: context.phrases,
          effects: [{ type: "speak", text: context.phrases[view.index] ?? "" }],
        };
      }
      if (item.id === "add") {
        const result = addPhrase(context.phrases, context.message);
        if (!result.ok) return rejected(view, context, addReasonText(result.reason));
        const phrase = result.list[result.index] ?? "";
        return {
          view: { kind: "list", index: result.index },
          phrases: result.list,
          effects: [
            { type: "add", text: context.message },
            { type: "announce", text: `Added. ${phrase}` },
          ],
        };
      }
      // Edit phrases.
      return enter({ kind: "edit", index: 0 }, context);
    }
    case "edit": {
      if (view.index < count)
        return enter({ kind: "actions", phrase: view.index, index: 0 }, context);
      // Restore defaults.
      return enter({ kind: "confirm-restore", index: 0 }, context);
    }
    case "actions": {
      if (item.id === "move-up") {
        const phrases = movePhraseUp(context.phrases, view.phrase);
        const position = view.phrase - 1;
        return {
          view: { kind: "actions", phrase: position, index: 0 },
          phrases,
          effects: [
            { type: "move-up", index: view.phrase },
            { type: "announce", text: `Moved up. ${position + 1} of ${phrases.length}` },
          ],
        };
      }
      // Delete: ask first, with Cancel highlighted.
      return enter({ kind: "confirm-delete", phrase: view.phrase, index: 0 }, context);
    }
    case "confirm-delete": {
      const phrase = context.phrases[view.phrase] ?? "";
      const phrases = deletePhrase(context.phrases, view.phrase);
      return {
        view: normaliseView({ kind: "edit", index: view.phrase }, { ...context, phrases }),
        phrases,
        effects: [
          { type: "delete", index: view.phrase },
          { type: "announce", text: `Deleted. ${phrase}` },
        ],
      };
    }
    case "confirm-restore": {
      return {
        view: { kind: "edit", index: 0 },
        phrases: restoreDefaultPhrases(),
        effects: [{ type: "restore" }, { type: "announce", text: "Default phrases restored" }],
      };
    }
  }
}

/** Applies one scan gesture to a view. Total: any view, any input, any context. */
export function phrasesNavReduce(
  view: PhrasesView,
  input: PhrasesNavInput,
  context: PhrasesNavContext,
): PhrasesNavResult {
  const valid = normaliseView(view, context);
  switch (input) {
    case "next": {
      const items = itemsFor(valid, context);
      const index = scanReduce({ listLength: items.length, index: valid.index }, { type: "next" })
        .state.index;
      const next = { ...valid, index } as PhrasesView;
      return {
        view: next,
        phrases: context.phrases,
        effects: [{ type: "announce", text: itemAnnouncement(items[index]) }],
      };
    }
    case "back":
      return back(valid, context);
    case "choose":
      return choose(valid, context);
  }
}
