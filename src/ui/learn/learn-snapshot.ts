/**
 * What the Learn screen renders, built after every event from the controller's state. Pure.
 */

import type { EffectiveTiming, Element } from "../../engine";
import type { LessonDefinition } from "../../data";
import type { SwitchSource } from "../../input";
import type { LearnProgress, LessonLengths, Persistence } from "../../state";
import type { LiveAnnouncement } from "../shared/LiveRegion";
import type { ScanItemView } from "../shared/ScanList";
import { GUIDE_DONE } from "./guide-steps";
import { keyingScreen, lessonCards } from "./learn-views";
import type { KeyingScreen, LearnView, LessonCard } from "./learn-views";

export interface LearnSnapshot {
  readonly kind: LearnView["kind"];
  readonly title: string;
  /** The Lesson_List cards, or the end-of-Guide list. Empty while keying. */
  readonly items: readonly (LessonCard | ScanItemView)[];
  readonly index: number;
  /** The Guide or Lesson in progress, or null on a list. */
  readonly keying: KeyingScreen | null;
  /** The elements keyed so far for the current letter. */
  readonly sequence: readonly Element[];
  readonly announcement: LiveAnnouncement;
  readonly activeSource: SwitchSource | null;
  readonly timing: EffectiveTiming;
  readonly now: number;
  readonly pressStartedAt: number | null;
  readonly persistence: Persistence;
}

export interface LearnSnapshotInput {
  readonly view: LearnView;
  readonly lessons: readonly LessonDefinition[];
  readonly progress: LearnProgress;
  readonly lessonLengths: LessonLengths;
  readonly persistence: Persistence;
  readonly sequence: readonly Element[];
  readonly announcement: LiveAnnouncement;
  readonly activeSource: SwitchSource | null;
  readonly timing: EffectiveTiming;
  readonly now: number;
  readonly pressStartedAt: number | null;
}

const GUIDE_END_ITEMS: readonly ScanItemView[] = [
  { id: "start", label: "Start talking", kind: "card", description: "Go to Compose." },
  { id: "lessons", label: "Lessons", kind: "card", description: "Learn the next letters." },
  { id: "close", label: "Close", kind: "back" },
];

function content(
  input: LearnSnapshotInput,
): Pick<LearnSnapshot, "title" | "items" | "index" | "keying"> {
  const { view } = input;
  switch (view.kind) {
    case "list":
      return {
        title: "Learn",
        items: lessonCards(input.lessons, input.progress, input.lessonLengths),
        index: view.index,
        keying: null,
      };
    case "guide-end":
      return { title: GUIDE_DONE, items: GUIDE_END_ITEMS, index: view.index, keying: null };
    case "guide":
    case "lesson": {
      const lesson = input.lessons.find((l) => l.number === view.state.lesson);
      const keying = keyingScreen(view, lesson);
      return { title: keying.heading, items: [], index: 0, keying };
    }
  }
}

export function buildLearnSnapshot(input: LearnSnapshotInput): LearnSnapshot {
  return {
    kind: input.view.kind,
    ...content(input),
    sequence: input.sequence,
    announcement: input.announcement,
    activeSource: input.activeSource,
    timing: input.timing,
    now: input.now,
    pressStartedAt: input.pressStartedAt,
    persistence: input.persistence,
  };
}
