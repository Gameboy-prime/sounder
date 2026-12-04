/**
 * What the Learn screen shows in each of its views, built from the lesson engine state and the
 * saved progress. Pure: the learn controller calls these after every
 * event, and the screen only renders the result.
 *
 *   list       First minute, Lesson 1 to 6, Back
 *   guide      the guided first minute, keyed with Morse
 *   guide-end  "You said Hi." with Start talking, Lessons, Close
 *   lesson     one Lesson, keyed with Morse
 */

import { buildTargets, currentTarget, encode, startGuide, startLesson } from "../../engine";
import type { Element, LessonState, LessonTarget } from "../../engine";
import type { LessonDefinition } from "../../data";
import type { LearnProgress } from "../../state";
import type { ScanItemView } from "../shared/ScanList";
import { UI_WORDS } from "../shared/ui-words";
import { GUIDE_LETTERS, GUIDE_STEP_COUNT, guideInstruction, guideStep } from "./guide-steps";

/** Where the Guide returns on Close or a long hold. */
export type GuideOpener = "welcome" | "list";

export type LearnView =
  | { readonly kind: "list"; readonly index: number }
  | {
      readonly kind: "guide";
      readonly state: LessonState;
      readonly from: GuideOpener;
      readonly guidance: string | null;
    }
  | { readonly kind: "guide-end"; readonly from: GuideOpener; readonly index: number }
  | { readonly kind: "lesson"; readonly state: LessonState; readonly guidance: string | null };

export interface LessonCard extends ScanItemView {
  readonly stamped: boolean;
}

/** The views where the operator keys Morse. */
export type KeyingView = Extract<LearnView, { kind: "guide" | "lesson" }>;
/** The views that are scan lists. */
export type LearnListView = Extract<LearnView, { kind: "list" | "guide-end" }>;

const LEARN_TITLE = "Learn";
const FIRST_MINUTE_LABEL = "First minute";

/** The end of the Guide: where to go next, then Close. */
export const GUIDE_END_ITEMS: readonly ScanItemView[] = [
  { id: "start", label: "Start talking", kind: "card", description: "Go to Compose." },
  { id: "lessons", label: "Lessons", kind: "card", description: "Learn the next letters." },
  { id: "close", label: UI_WORDS.back, kind: "back" },
];

/** The same Guide or Lesson, showing `text` as the hint under the target, or none for null. */
export function withGuidance(view: KeyingView, text: string | null): KeyingView {
  return { ...view, guidance: text };
}

export function isKeying(view: LearnView): view is KeyingView {
  return view.kind === "guide" || view.kind === "lesson";
}

/** The Guide at its first step. */
export function guideView(from: GuideOpener): KeyingView {
  return { kind: "guide", state: startGuide(GUIDE_LETTERS), from, guidance: null };
}

/** A lesson in progress resumes where it was left; any other starts from its first letter. */
export function lessonView(lesson: LessonDefinition, progress: LearnProgress): KeyingView {
  const saved = progress.inProgress;
  const resume = saved?.lesson === lesson.number ? saved.position : 0;
  const targets = buildTargets(
    lesson.letters,
    lesson.practice.map((item) => item.text),
  );
  return { kind: "lesson", state: startLesson(lesson.number, targets, resume), guidance: null };
}

/** The lesson list card after a lesson's own, so finishing or leaving it offers the next one. */
export function cardAfter(lessons: readonly LessonDefinition[], lesson: number): number {
  return lessons.findIndex((candidate) => candidate.number === lesson) + 1;
}

/** The lesson list: First minute, one card per lesson, then Back. */
export function lessonCards(
  lessons: readonly LessonDefinition[],
  progress: LearnProgress,
  lengths: ReadonlyMap<number, number>,
): readonly LessonCard[] {
  const cards = lessons.map((lesson): LessonCard => {
    const done = progress.finished.includes(lesson.number);
    const inProgress =
      progress.inProgress?.lesson === lesson.number ? progress.inProgress.position : null;
    const total = lengths.get(lesson.number) ?? 0;
    const description =
      inProgress !== null && inProgress > 0
        ? `${inProgress} of ${total}`
        : done
          ? "Choose to practise again."
          : `${lesson.letters.length} new letters`;
    return {
      id: `lesson-${lesson.number}`,
      label: `Lesson ${lesson.number}`,
      kind: "card",
      value: lesson.letters.join(" "),
      description,
      stamped: done,
    };
  });
  return [
    {
      id: "first-minute",
      label: FIRST_MINUTE_LABEL,
      kind: "card",
      description: "A dot, a dash, and your first word.",
      stamped: false,
    },
    ...cards,
    { id: "back", label: UI_WORDS.back, kind: "back", stamped: false },
  ];
}

/** The first unfinished lesson's card, or First minute when every lesson is finished. */
export function firstUnfinishedIndex(
  lessons: readonly LessonDefinition[],
  progress: LearnProgress,
): number {
  const index = lessons.findIndex((lesson) => !progress.finished.includes(lesson.number));
  return index === -1 ? 0 : index + 1;
}

interface KeyingTarget {
  /** The letter, or null for a dot or dash step. */
  readonly letter: string | null;
  /** The code drawn as shapes under the letter. */
  readonly code: readonly Element[];
  /** The text equivalent of the shapes, one natural sentence: "E is one dot. Tap once." */
  readonly words: string;
}

const COUNT_WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight"];

const countWord = (count: number): string => COUNT_WORDS[count] ?? String(count);

/** The elements grouped into runs of the same kind: dot dot dash is two dots, then one dash. */
function runsOf(code: readonly Element[]): { element: Element; count: number }[] {
  const runs: { element: Element; count: number }[] = [];
  for (const element of code) {
    const last = runs[runs.length - 1];
    if (last?.element === element) last.count += 1;
    else runs.push({ element, count: 1 });
  }
  return runs;
}

/** "a dot", "three dashes". Alone in a code, a single element is "one dot". */
function runShapes(
  { element, count }: { element: Element; count: number },
  alone: boolean,
): string {
  const noun = count === 1 ? element : `${element}${element === "dash" ? "es" : "s"}`;
  return count === 1 ? `${alone ? "one" : "a"} ${noun}` : `${countWord(count)} ${noun}`;
}

/** "tap once", "hold twice", "tap three times". */
function runPresses({ element, count }: { element: Element; count: number }): string {
  const verb = element === "dot" ? "tap" : "hold";
  return `${verb} ${count === 1 ? "once" : count === 2 ? "twice" : `${countWord(count)} times`}`;
}

const capitalise = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * What a letter's code is and what to do, as one natural sentence that never says the letter
 * twice: "E is one dot. Tap once." and "B is a dash, then three dots. Hold once, then tap three
 * times."
 */
export function learnStatusSentence(letter: string, code: readonly Element[]): string {
  const runs = runsOf(code);
  const alone = runs.length === 1;
  const shapes = runs.map((run) => runShapes(run, alone)).join(", then ");
  const presses = runs.map(runPresses).join(", then ");
  return `${letter} is ${shapes}. ${capitalise(presses)}.`;
}

export interface KeyingScreen {
  readonly heading: string;
  readonly instruction: string;
  readonly target: KeyingTarget | null;
  /** A practice word, with how many of its letters are keyed. */
  readonly word: { readonly text: string; readonly keyed: number } | null;
  readonly guidance: string | null;
}

/**
 * The one line the status and the live region say for a keying screen: the sentence for the
 * letter ("E is one dot. Tap once."), after the instruction only when the instruction is about
 * the practice word. A dot or dash step has no letter, so its instruction says it all.
 */
export function statusText(screen: KeyingScreen): string {
  const { target, word, instruction } = screen;
  if (target === null || target.letter === null) return instruction;
  return word === null ? target.words : `${instruction} ${target.words}`;
}

function targetView(target: LessonTarget): KeyingTarget {
  if (target.kind === "element") {
    return { letter: null, code: [target.element], words: target.element };
  }
  const code = encode(target.letter)[0] ?? [];
  return { letter: target.letter, code, words: learnStatusSentence(target.letter, code) };
}

function practiceWord(
  lesson: LessonDefinition,
  position: number,
): { text: string; keyed: number } | null {
  let start = lesson.letters.length;
  for (const item of lesson.practice) {
    const end = start + item.text.length;
    if (position >= start && position < end) return { text: item.text, keyed: position - start };
    start = end;
  }
  return null;
}

/** What a Guide or Lesson view shows at its current position. */
export function keyingScreen(
  view: Extract<LearnView, { kind: "guide" | "lesson" }>,
  lesson: LessonDefinition | undefined,
): KeyingScreen {
  const target = currentTarget(view.state);
  const position = view.state.position;
  if (view.kind === "guide") {
    return {
      heading: `${FIRST_MINUTE_LABEL} · Step ${guideStep(position)} of ${GUIDE_STEP_COUNT}`,
      instruction: guideInstruction(position),
      target: target ? targetView(target) : null,
      word: position >= 4 ? { text: "HI", keyed: position - 4 } : null,
      guidance: view.guidance,
    };
  }
  const word = lesson ? practiceWord(lesson, position) : null;
  const letter = target?.kind === "letter" ? target.letter : "";
  return {
    heading: lesson ? `Lesson ${lesson.number} · ${lesson.letters.join(" ")}` : LEARN_TITLE,
    instruction: word ? `Key the word “${word.text}”, letter by letter.` : `Key ${letter}.`,
    target: target ? targetView(target) : null,
    word,
    guidance: view.guidance,
  };
}
