/**
 * Lesson engine: the rules of the guided first minute and the lessons (settings-and-learn
 * Requirement 27).
 *
 * A lesson is an ordered list of targets. The Guide starts with two element targets (make a
 * dot, make a dash) and then letters; a Lesson has only letters: its new letters, then the
 * letters of its two practice words. The position moves on by one exactly when the operator
 * produces the current target. Anything else (another letter, a command, a rejected sequence,
 * the wrong element) keeps the position and asks for the path to be lit again. Nothing fails,
 * nothing is scored and nothing runs on a timer.
 *
 * `back` (a long hold) always gives a `leave` effect carrying the position to save, so no state
 * can trap the operator.
 *
 * Pure reducer: no React, no DOM, no storage, no clock, no randomness. Total over any event in
 * any state. The caller passes the lesson's letters and words in, so the engine imports no data.
 */

import type { Element } from "./types.js";

export type LessonTarget =
  | { readonly kind: "element"; readonly element: Element }
  | { readonly kind: "letter"; readonly letter: string };

export interface LessonState {
  readonly kind: "guide" | "lesson";
  /** 1 to 6 for a Lesson, null for the Guide. */
  readonly lesson: number | null;
  readonly targets: readonly LessonTarget[];
  /** Index of the current target; equal to `targets.length` once finished. */
  readonly position: number;
  readonly finished: boolean;
}

export type LessonEvent =
  /** A dot or dash element, as the keyer emits it on release. */
  | { readonly type: "element"; readonly value: Element }
  /** A committed letter. */
  | { readonly type: "letter"; readonly value: string }
  /** A command or a rejected sequence: nothing the lesson asked for. */
  | { readonly type: "wrong" }
  /** A long hold. */
  | { readonly type: "back" }
  /** Start a finished lesson again from its first letter. */
  | { readonly type: "restart" };

export type LessonEffect =
  | { readonly type: "advance"; readonly position: number }
  /** Show the path to the target again; `committed` is the letter produced, if any. */
  | { readonly type: "relight"; readonly committed: string | null }
  | { readonly type: "finished" }
  /** Leave the lesson; `position` is what to save. */
  | { readonly type: "leave"; readonly position: number };

export interface LessonResult {
  readonly state: LessonState;
  readonly effects: readonly LessonEffect[];
}

/** The letters as targets: the lesson's letters in order, then each practice word letter by letter. */
export function buildTargets(
  letters: readonly string[],
  words: readonly string[],
): readonly LessonTarget[] {
  const spelled = words.flatMap((word) => [...word.toUpperCase()]);
  return [...letters.map((l) => l.toUpperCase()), ...spelled].map((letter) => ({
    kind: "letter" as const,
    letter,
  }));
}

/** A Lesson, resuming at `position` when it lies inside the lesson. */
export function startLesson(
  lesson: number,
  targets: readonly LessonTarget[],
  position = 0,
): LessonState {
  const start =
    Number.isInteger(position) && position >= 0 && position < targets.length ? position : 0;
  return { kind: "lesson", lesson, targets, position: start, finished: targets.length === 0 };
}

/** The Guide: a dot, a dash, then the given letters. */
export function startGuide(letters: readonly string[]): LessonState {
  const targets: LessonTarget[] = [
    { kind: "element", element: "dot" },
    { kind: "element", element: "dash" },
    ...buildTargets(letters, []),
  ];
  return { kind: "guide", lesson: null, targets, position: 0, finished: false };
}

export function currentTarget(state: LessonState): LessonTarget | null {
  return state.finished ? null : (state.targets[state.position] ?? null);
}

function advance(state: LessonState): LessonResult {
  const position = state.position + 1;
  const finished = position >= state.targets.length;
  return {
    state: { ...state, position, finished },
    effects: finished
      ? [{ type: "advance", position }, { type: "finished" }]
      : [{ type: "advance", position }],
  };
}

const unchanged = (state: LessonState): LessonResult => ({ state, effects: [] });

export function lessonReduce(state: LessonState, event: LessonEvent): LessonResult {
  if (event.type === "back") {
    return { state, effects: [{ type: "leave", position: state.position }] };
  }
  if (event.type === "restart") {
    if (!state.finished) return unchanged(state);
    return { state: { ...state, position: 0, finished: state.targets.length === 0 }, effects: [] };
  }
  const target = currentTarget(state);
  if (target === null) return unchanged(state);
  switch (event.type) {
    case "element":
      if (target.kind !== "element") return unchanged(state);
      return target.element === event.value
        ? advance(state)
        : { state, effects: [{ type: "relight", committed: null }] };
    case "letter": {
      if (target.kind !== "letter") return unchanged(state);
      const value = event.value.toUpperCase();
      return value === target.letter
        ? advance(state)
        : { state, effects: [{ type: "relight", committed: value }] };
    }
    case "wrong":
      return { state, effects: [{ type: "relight", committed: null }] };
  }
}
