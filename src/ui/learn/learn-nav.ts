/**
 * The Learn screen's two scan lists as a pure navigator: the lesson list, and the end of the
 * Guide. A gesture gives the next view and the effects the controller carries out.
 *
 * Switch path (one-switch.md): tap moves to the next item and wraps, hold chooses, long hold
 * goes back. Both lists end with an item that leaves (Back on the lesson list, Close at the end
 * of the Guide).
 */

import type { LessonDefinition } from "../../data";
import type { ScanGesture } from "../shared/scan-gesture";
import { nextScanIndex } from "../shared/scan-step";
import { GUIDE_END_ITEMS } from "./learn-views";
import type { LearnListView, LessonCard } from "./learn-views";

export type LearnNavEffect =
  | { readonly type: "announce"; readonly text: string }
  /** The "item chosen" cue, before whatever the choice opens. */
  | { readonly type: "item-chosen" }
  /** Leave Learn for Compose. */
  | { readonly type: "leave" }
  | { readonly type: "open-guide" }
  | { readonly type: "open-lesson"; readonly lesson: LessonDefinition }
  /** The lesson list, on `index`, or on the first unfinished lesson when absent. */
  | { readonly type: "show-list"; readonly index?: number };

export interface LearnNavContext {
  /** The lesson list as it is shown now: First minute, one card per lesson, then Back. */
  readonly cards: readonly LessonCard[];
  readonly lessons: readonly LessonDefinition[];
}

export interface LearnNavResult {
  readonly view: LearnListView;
  readonly effects: readonly LearnNavEffect[];
}

/** What is said when an item is highlighted. */
function learnItemAnnouncement(view: LearnListView, context: LearnNavContext): string {
  if (view.kind === "guide-end") return GUIDE_END_ITEMS[view.index]?.label ?? "";
  const card = context.cards[view.index];
  if (!card) return "";
  return `${card.label}${card.value ? `: ${card.value}` : ""}. ${card.description ?? ""}`;
}

function chooseCard(index: number, context: LearnNavContext): LearnNavEffect | null {
  const card = context.cards[index];
  if (!card || card.kind === "back") return { type: "leave" };
  if (card.id === "first-minute") return { type: "open-guide" };
  const lesson = context.lessons[index - 1];
  return lesson ? { type: "open-lesson", lesson } : null;
}

/** Start talking leaves for Compose, Lessons shows the list, Close goes back where the Guide began. */
function chooseAtGuideEnd(
  view: Extract<LearnListView, { kind: "guide-end" }>,
  index: number,
): LearnNavEffect {
  if (index === 0) return { type: "leave" };
  if (index === 1) return { type: "show-list" };
  return view.from === "welcome" ? { type: "leave" } : { type: "show-list", index: 0 };
}

export function learnNavReduce(
  view: LearnListView,
  gesture: Exclude<ScanGesture, "ignored">,
  context: LearnNavContext,
): LearnNavResult {
  if (gesture === "next") {
    const length = view.kind === "list" ? context.cards.length : GUIDE_END_ITEMS.length;
    const next = { ...view, index: nextScanIndex(view.index, length) };
    return {
      view: next,
      effects: [{ type: "announce", text: learnItemAnnouncement(next, context) }],
    };
  }
  const outcome: LearnNavEffect | null =
    view.kind === "list"
      ? gesture === "back"
        ? { type: "leave" }
        : chooseCard(view.index, context)
      : chooseAtGuideEnd(view, gesture === "back" ? GUIDE_END_ITEMS.length - 1 : view.index);
  return {
    view,
    effects: outcome ? [{ type: "item-chosen" }, outcome] : [{ type: "item-chosen" }],
  };
}
