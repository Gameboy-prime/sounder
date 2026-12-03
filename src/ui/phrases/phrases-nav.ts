/**
 * Phrases navigator: the views of the Phrases_Screen as a pure reducer.
 *
 * Views and their scan lists (one-switch.md: tap next, hold choose, long hold back):
 *
 *   list             each phrase, "Add current message", "Edit phrases", "Back"   (title "Phrases")
 *   edit             each phrase, "Restore defaults", "Back"                       (title "Edit phrases")
 *   actions          "Move up", "Delete", "Back"                                   (title: the phrase)
 *   confirm-delete   "Cancel", "Delete"                                            (title: Delete "the phrase"?)
 *   confirm-restore  "Cancel", "Restore defaults"                                  (title: Restore the default phrases? ...)
 *
 * Every list ends with Back, and each Confirmation_Step starts with Cancel. `back` (a long hold)
 * goes up one level: confirm-delete → actions at Delete, confirm-restore → edit at Restore
 * defaults, actions → edit at the same phrase, edit → list at Edit phrases, list → leave.
 *
 * The reducer computes the Phrase_List after its effects with the Phrase_Ops, and the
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

export type PhrasesView =
  | { readonly kind: "list"; readonly index: number }
  | { readonly kind: "edit"; readonly index: number }
  | { readonly kind: "actions"; readonly phrase: number; readonly index: number }
  | { readonly kind: "confirm-delete"; readonly phrase: number; readonly index: number }
  | { readonly kind: "confirm-restore"; readonly index: number };

export interface NavContext {
  readonly phrases: PhraseList;
  /** The Compose Message, for Add current message. */
  readonly message: string;
}

export type NavEffect =
  | { readonly type: "speak"; readonly text: string }
  | { readonly type: "add"; readonly text: string }
  | { readonly type: "move-up"; readonly index: number }
  | { readonly type: "delete"; readonly index: number }
  | { readonly type: "restore" }
  | { readonly type: "leave" }
  | { readonly type: "rejected"; readonly reason: string }
  | { readonly type: "announce"; readonly text: string };

export interface NavResult {
  readonly view: PhrasesView;
  /** The list after the effects; the same object as ctx.phrases when nothing changed. */
  readonly phrases: PhraseList;
  readonly effects: readonly NavEffect[];
}

export type NavInput = "next" | "choose" | "back";

export const INITIAL_VIEW: PhrasesView = { kind: "list", index: 0 };

export const PHRASES_TITLE = "Phrases";
export const EDIT_TITLE = "Edit phrases";
export const RESTORE_TITLE = "Restore the default phrases? Phrases you added will be removed.";
export const ALREADY_FIRST = "Already first.";

export const LABELS = {
  add: "Add current message",
  edit: "Edit phrases",
  back: "Back",
  restore: "Restore defaults",
  moveUp: "Move up",
  delete: "Delete",
  cancel: "Cancel",
} as const;

const ADD_REASONS: Readonly<Record<AddRejection, string>> = {
  empty: "Nothing to add. Write a message in Compose first.",
  duplicate: "Already in your phrases.",
  "too-long": "Too long. A phrase can have up to 120 characters.",
  full: "Your list is full. Delete a phrase first.",
};

/** The visible reason for an unavailable Add current message (Requirements 6.4 to 6.7). */
export function addReasonText(reason: AddRejection): string {
  return ADD_REASONS[reason];
}

/** Title of the delete Confirmation_Step, with the phrase quoted. */
export function deleteTitle(phrase: string): string {
  return `Delete "${phrase}"?`;
}

function phraseItems(phrases: PhraseList): ScanItemView[] {
  return phrases.map((text, i) => ({ id: `phrase-${i}`, label: text, kind: "phrase" as const }));
}

/**
 * The view with its phrase and index made valid for the current context. A phrase view whose
 * phrase no longer exists falls back to the edit view.
 */
export function normaliseView(view: PhrasesView, ctx: NavContext): PhrasesView {
  const count = ctx.phrases.length;
  let v: PhrasesView = view;
  if (v.kind === "actions" || v.kind === "confirm-delete") {
    if (count === 0) {
      v = { kind: "edit", index: 0 };
    } else {
      const phrase = Number.isInteger(v.phrase) ? Math.min(Math.max(v.phrase, 0), count - 1) : 0;
      if (phrase !== v.phrase) v = { ...v, phrase };
    }
  }
  const length = itemsFor(v, ctx).length;
  const raw = Number.isInteger(v.index) && v.index >= 0 ? v.index : 0;
  const index = updateListLength({ listLength: length, index: raw }, length).index;
  return index === v.index ? v : { ...v, index };
}

function itemsFor(view: PhrasesView, ctx: NavContext): readonly ScanItemView[] {
  switch (view.kind) {
    case "list": {
      const reason = addRejection(ctx.phrases, ctx.message);
      const add: ScanItemView =
        reason === null
          ? { id: "add", label: LABELS.add, kind: "action" }
          : { id: "add", label: LABELS.add, kind: "action", unavailable: addReasonText(reason) };
      return [
        ...phraseItems(ctx.phrases),
        add,
        { id: "edit", label: LABELS.edit, kind: "action" },
        { id: "back", label: LABELS.back, kind: "back" },
      ];
    }
    case "edit":
      return [
        ...phraseItems(ctx.phrases),
        { id: "restore", label: LABELS.restore, kind: "action" },
        { id: "back", label: LABELS.back, kind: "back" },
      ];
    case "actions": {
      const moveUp: ScanItemView =
        view.phrase === 0
          ? { id: "move-up", label: LABELS.moveUp, kind: "action", unavailable: ALREADY_FIRST }
          : { id: "move-up", label: LABELS.moveUp, kind: "action" };
      return [
        moveUp,
        { id: "delete", label: LABELS.delete, kind: "action" },
        { id: "back", label: LABELS.back, kind: "back" },
      ];
    }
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
export function navItems(view: PhrasesView, ctx: NavContext): readonly ScanItemView[] {
  return itemsFor(normaliseView(view, ctx), ctx);
}

/** The visible title of a view. */
export function navTitle(view: PhrasesView, ctx: NavContext): string {
  const v = normaliseView(view, ctx);
  switch (v.kind) {
    case "list":
      return PHRASES_TITLE;
    case "edit":
      return EDIT_TITLE;
    case "actions":
      return ctx.phrases[v.phrase] ?? EDIT_TITLE;
    case "confirm-delete":
      return deleteTitle(ctx.phrases[v.phrase] ?? "");
    case "confirm-restore":
      return RESTORE_TITLE;
  }
}

/** Joins two sentences: a full stop is added only when the first does not end in one. */
function join(first: string, second: string): string {
  return /[.?!]$/.test(first) ? `${first} ${second}` : `${first}. ${second}`;
}

/** What is announced for a highlighted item: its label, then "Unavailable. {reason}" when it is one. */
export function itemAnnouncement(item: ScanItemView | undefined): string {
  if (!item) return "";
  return item.unavailable === undefined
    ? item.label
    : join(item.label, `Unavailable. ${item.unavailable}`);
}

/** The title of a view followed by its highlighted item (Requirement 7.6). */
function viewAnnouncement(view: PhrasesView, ctx: NavContext): string {
  const v = normaliseView(view, ctx);
  return join(navTitle(v, ctx), itemAnnouncement(itemsFor(v, ctx)[v.index]));
}

/** Moves to `view` and announces its title and highlighted item. */
function enter(view: PhrasesView, ctx: NavContext, effects: readonly NavEffect[] = []): NavResult {
  const v = normaliseView(view, ctx);
  return {
    view: v,
    phrases: ctx.phrases,
    effects: [...effects, { type: "announce", text: viewAnnouncement(v, ctx) }],
  };
}

/** One level up (a long hold, or Back or Cancel chosen). */
function back(view: PhrasesView, ctx: NavContext): NavResult {
  switch (view.kind) {
    case "list":
      return { view, phrases: ctx.phrases, effects: [{ type: "leave" }] };
    case "edit":
      return enter({ kind: "list", index: ctx.phrases.length + 1 }, ctx);
    case "actions":
      return enter({ kind: "edit", index: view.phrase }, ctx);
    case "confirm-delete":
      return enter({ kind: "actions", phrase: view.phrase, index: 1 }, ctx);
    case "confirm-restore":
      return enter({ kind: "edit", index: ctx.phrases.length }, ctx);
  }
}

function rejected(view: PhrasesView, ctx: NavContext, reason: string): NavResult {
  return { view, phrases: ctx.phrases, effects: [{ type: "rejected", reason }] };
}

function choose(view: PhrasesView, ctx: NavContext): NavResult {
  const items = itemsFor(view, ctx);
  const item = items[view.index];
  const count = ctx.phrases.length;
  if (!item) return { view, phrases: ctx.phrases, effects: [] };
  if (item.id === "back" || item.id === "cancel") return back(view, ctx);

  switch (view.kind) {
    case "list": {
      if (view.index < count) {
        return {
          view,
          phrases: ctx.phrases,
          effects: [{ type: "speak", text: ctx.phrases[view.index] ?? "" }],
        };
      }
      if (item.id === "add") {
        const result = addPhrase(ctx.phrases, ctx.message);
        if (!result.ok) return rejected(view, ctx, addReasonText(result.reason));
        const phrase = result.list[result.index] ?? "";
        return {
          view: { kind: "list", index: result.index },
          phrases: result.list,
          effects: [
            { type: "add", text: ctx.message },
            { type: "announce", text: `Added. ${phrase}` },
          ],
        };
      }
      // Edit phrases.
      return enter({ kind: "edit", index: 0 }, ctx);
    }
    case "edit": {
      if (view.index < count) return enter({ kind: "actions", phrase: view.index, index: 0 }, ctx);
      // Restore defaults.
      return enter({ kind: "confirm-restore", index: 0 }, ctx);
    }
    case "actions": {
      if (item.id === "move-up") {
        if (item.unavailable !== undefined) return rejected(view, ctx, item.unavailable);
        const phrases = movePhraseUp(ctx.phrases, view.phrase);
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
      return enter({ kind: "confirm-delete", phrase: view.phrase, index: 0 }, ctx);
    }
    case "confirm-delete": {
      const phrase = ctx.phrases[view.phrase] ?? "";
      const phrases = deletePhrase(ctx.phrases, view.phrase);
      return {
        view: normaliseView({ kind: "edit", index: view.phrase }, { ...ctx, phrases }),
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
export function navReduce(view: PhrasesView, input: NavInput, ctx: NavContext): NavResult {
  const v = normaliseView(view, ctx);
  switch (input) {
    case "next": {
      const items = itemsFor(v, ctx);
      const index = scanReduce({ listLength: items.length, index: v.index }, { type: "next" }).state
        .index;
      const next = { ...v, index } as PhrasesView;
      return {
        view: next,
        phrases: ctx.phrases,
        effects: [{ type: "announce", text: itemAnnouncement(items[index]) }],
      };
    }
    case "back":
      return back(v, ctx);
    case "choose":
      return choose(v, ctx);
  }
}
