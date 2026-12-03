/**
 * Learn_Controller: the Lesson_List, the guided first minute and the Lessons (settings-and-learn
 * Requirements 24 to 28). It owns the Learn screen's view, runs the real keyer with the session's
 * timing so the operator learns on the same switch reading as Compose, turns keyer outputs into
 * Lesson_Engine events, saves progress, and publishes one immutable snapshot.
 *
 * Switch path (one-switch.md):
 *   - Lesson_List and the end of the Guide: tap next, hold choose, long hold back.
 *   - Guide and Lessons: tap is a dot, hold is a dash, long hold leaves (saving the position).
 *     SOS keyed as one unbroken sequence raises the Alarm, as in Compose.
 * Nothing here runs on a timer: frames run only while the switch is down or a letter waits.
 */

import type { Session } from "../../compose";
import {
  initialKeyerState,
  keyerReduce,
  lessonReduce,
  buildTargets,
  startGuide,
  startLesson,
} from "../../engine";
import type { KeyerOutput, KeyerState, LessonEvent, LessonResult } from "../../engine";
import type { LessonDefinition } from "../../data";
import type { Haptics, SwitchEvent } from "../../input";
import type { LearnProgressStore, LessonLengths, SettingsStore } from "../../state";
import type { Speaker } from "../../speech";
import type { LiveAnnouncement } from "../shared/LiveRegion";
import { scanGesture } from "../shared/scan-gesture";
import { createSwitchPresses } from "../shared/switch-presses";
import type { FinishedPress, SwitchPressesDeps } from "../shared/switch-presses";
import { GUIDE_DONE, GUIDE_LETTERS, GUIDE_WORD, guidance, guideInstruction } from "./guide-steps";
import { firstUnfinishedIndex, keyingScreen, lessonCards } from "./learn-views";
import type { GuideOpener, LearnView } from "./learn-views";
import { buildLearnSnapshot } from "./learn-snapshot";
import type { LearnSnapshot } from "./learn-snapshot";

export interface LearnControllerDeps extends SwitchPressesDeps {
  readonly session: Session;
  readonly settings: Pick<SettingsStore, "getSettings">;
  readonly speaker: Speaker;
  readonly haptics: Pick<Haptics, "letterPulse">;
  readonly progress: LearnProgressStore;
  readonly lessons: readonly LessonDefinition[];
  readonly lessonLengths: LessonLengths;
}

/** The Learn screen opens on the Lesson_List (from More) or in the Guide (from Welcome_Choices). */
export type LearnOpening =
  { readonly kind: "list" } | { readonly kind: "guide"; readonly from: GuideOpener };

export interface LearnController {
  getSnapshot(): LearnSnapshot;
  subscribe(listener: () => void): () => void;
  start(): void;
  stop(): void;
  /** Keyed SOS. */
  onAlarm(listener: () => void): () => void;
  /** The operator left Learn for Compose. */
  onLeave(listener: () => void): () => void;
}

const GUIDE_END_ITEMS = 3;

export function createLearnController(
  deps: LearnControllerDeps,
  opening: LearnOpening,
): LearnController {
  const { session, sound, speaker, progress, lessons } = deps;
  let view: LearnView = openingView(opening);
  let keyer: KeyerState = freshKeyer();
  let announcement: LiveAnnouncement = { id: 0, text: "" };
  const listeners = new Set<() => void>();
  const alarmListeners = new Set<() => void>();
  const leaveListeners = new Set<() => void>();
  let snapshot: LearnSnapshot;

  function openingView(open: LearnOpening): LearnView {
    if (open.kind === "guide")
      return { kind: "guide", state: startGuide(GUIDE_LETTERS), from: open.from, guidance: null };
    return listView();
  }

  function listView(index?: number): Extract<LearnView, { kind: "list" }> {
    return { kind: "list", index: index ?? firstUnfinishedIndex(lessons, progress.get()) };
  }

  function freshKeyer(): KeyerState {
    const twoSwitch = deps.settings.getSettings().keyingMode === "two-switch";
    return initialKeyerState(twoSwitch ? { twoSwitch: true, dotSwitchId: "dot" } : undefined);
  }

  function announce(text: string): void {
    announcement = { id: announcement.id + 1, text };
  }

  function leave(): void {
    for (const listener of [...leaveListeners]) listener();
  }

  function lessonOf(number: number | null): LessonDefinition | undefined {
    return lessons.find((lesson) => lesson.number === number);
  }

  // ── entering views ──────────────────────────────────────────────────────

  function showList(index?: number): void {
    const next = listView(index);
    view = next;
    const card = lessonCards(lessons, progress.get(), deps.lessonLengths)[next.index];
    announce(`Learn. ${card?.label ?? ""}`);
  }

  function announceTarget(): void {
    if (view.kind !== "guide" && view.kind !== "lesson") return;
    const screen = keyingScreen(view, lessonOf(view.state.lesson));
    announce(screen.target ? `${screen.instruction} ${screen.target.words}` : screen.instruction);
  }

  function openLesson(lesson: LessonDefinition): void {
    // A lesson in progress resumes; a finished one starts again from its first letter.
    const saved = progress.get().inProgress;
    const resume = saved?.lesson === lesson.number ? saved.position : 0;
    const targets = buildTargets(
      lesson.letters,
      lesson.practice.map((item) => item.text),
    );
    view = { kind: "lesson", state: startLesson(lesson.number, targets, resume), guidance: null };
    keyer = freshKeyer();
    announceTarget();
  }

  function openGuide(from: GuideOpener): void {
    view = { kind: "guide", state: startGuide(GUIDE_LETTERS), from, guidance: null };
    keyer = freshKeyer();
    announce(guideInstruction(0));
  }

  // ── lesson engine ───────────────────────────────────────────────────────

  function applyLesson(event: LessonEvent): void {
    if (view.kind !== "guide" && view.kind !== "lesson") return;
    const result: LessonResult = lessonReduce(view.state, event);
    const current = view;
    view = { ...current, state: result.state };
    for (const effect of result.effects) {
      switch (effect.type) {
        case "advance":
          keyer = freshKeyer();
          view = { ...view, guidance: null } as LearnView;
          if (!result.state.finished && result.state.lesson !== null) {
            progress.savePosition(result.state.lesson, effect.position);
          }
          announceTarget();
          break;
        case "relight": {
          const target = targetOf(current);
          const text = target ? guidance(target, effect.committed) : "";
          view = { ...view, guidance: text } as LearnView;
          announce(text);
          break;
        }
        case "finished":
          finish(current);
          break;
        case "leave":
          leaveKeying(current, effect.position);
          break;
      }
    }
  }

  function targetOf(v: LearnView) {
    if (v.kind !== "guide" && v.kind !== "lesson") return null;
    return v.state.targets[v.state.position] ?? null;
  }

  function finish(current: LearnView): void {
    if (current.kind === "guide") {
      speaker.speak(GUIDE_WORD);
      view = { kind: "guide-end", from: current.from, index: 0 };
      announce(`${GUIDE_DONE} Start talking`);
      return;
    }
    if (current.kind !== "lesson" || current.state.lesson === null) return;
    const number = current.state.lesson;
    progress.markFinished(number);
    showList(lessons.findIndex((lesson) => lesson.number === number) + 1);
    announce(`Lesson ${number} done`);
  }

  function leaveKeying(current: LearnView, position: number): void {
    if (current.kind === "guide") {
      if (current.from === "welcome") leave();
      else showList(0);
      return;
    }
    if (current.kind !== "lesson" || current.state.lesson === null) return;
    const number = current.state.lesson;
    if (!current.state.finished) progress.savePosition(number, position);
    showList(lessons.findIndex((lesson) => lesson.number === number) + 1);
  }

  // ── keyer ───────────────────────────────────────────────────────────────

  function handleOutput(output: KeyerOutput): void {
    switch (output.type) {
      case "element":
        applyLesson({ type: "element", value: output.value });
        break;
      case "character":
        sound.playLetterCommitted();
        deps.haptics.letterPulse(output.timestamp);
        applyLesson({ type: "letter", value: output.value });
        break;
      case "command":
        if (output.value === "cmd:alarm") {
          for (const listener of [...alarmListeners]) listener();
          break;
        }
        sound.playRejected();
        applyLesson({ type: "wrong" });
        break;
      case "rejected":
        sound.playRejected();
        applyLesson({ type: "wrong" });
        break;
      case "long-hold":
        applyLesson({ type: "back" });
        break;
      case "space":
        // Lessons ignore word pauses (Requirement 26.12).
        break;
    }
  }

  function runKeyer(event: Parameters<typeof keyerReduce>[1], source: SwitchEvent["source"]): void {
    if (view.kind !== "guide" && view.kind !== "lesson") return;
    const timing = session.timing(source);
    const result = keyerReduce(keyer, event, timing.config, timing.adaptive);
    keyer = result.state;
    session.setAdaptive(source, result.adaptive);
    for (const output of result.outputs) {
      handleOutput(output);
      if (view.kind !== "guide" && view.kind !== "lesson") break;
    }
  }

  // ── scan lists ──────────────────────────────────────────────────────────

  function chooseInList(index: number): void {
    const cards = lessonCards(lessons, progress.get(), deps.lessonLengths);
    const card = cards[index];
    if (!card || card.kind === "back") return leave();
    if (card.id === "first-minute") return openGuide("list");
    const lesson = lessons[index - 1];
    if (lesson) openLesson(lesson);
  }

  function chooseAtGuideEnd(from: GuideOpener, index: number): void {
    if (index === 0) return leave();
    if (index === 1) return showList();
    if (from === "welcome") leave();
    else showList(0);
  }

  function onScanPress(press: FinishedPress): void {
    if (view.kind !== "list" && view.kind !== "guide-end") return;
    const gesture = scanGesture(
      press.upAt - press.downAt,
      session.effective(press.source),
      deps.settings.getSettings().keyingMode === "two-switch",
      press.switchId,
    );
    if (gesture === "ignored") return;
    const length =
      view.kind === "list"
        ? lessonCards(lessons, progress.get(), deps.lessonLengths).length
        : GUIDE_END_ITEMS;
    if (gesture === "next") {
      view = { ...view, index: (view.index + 1) % length };
      announce(scanLabel(view));
      return;
    }
    sound.playItemChosen();
    if (view.kind === "list") return gesture === "back" ? leave() : chooseInList(view.index);
    return chooseAtGuideEnd(view.from, gesture === "back" ? 2 : view.index);
  }

  function scanLabel(v: LearnView): string {
    if (v.kind === "list") {
      const card = lessonCards(lessons, progress.get(), deps.lessonLengths)[v.index];
      return card
        ? `${card.label}${card.value ? `: ${card.value}` : ""}. ${card.description ?? ""}`
        : "";
    }
    return v.kind === "guide-end" ? (["Start talking", "Lessons", "Close"][v.index] ?? "") : "";
  }

  // ── presses ─────────────────────────────────────────────────────────────

  const presses = createSwitchPresses(deps, {
    onDown(event) {
      runKeyer(
        { type: "down", timestamp: event.timestamp, switchId: event.switchId },
        event.source,
      );
    },
    onPress(press) {
      if (view.kind === "guide" || view.kind === "lesson") {
        runKeyer({ type: "up", timestamp: press.upAt, switchId: press.switchId }, press.source);
      } else {
        onScanPress(press);
      }
    },
    onFrame(now) {
      runKeyer({ type: "tick", timestamp: now }, presses.activeSource() ?? "keyboard");
    },
    wantsFrames: () =>
      (view.kind === "guide" || view.kind === "lesson") && keyer.sequence.length > 0,
    onInterrupt() {
      keyer = freshKeyer();
    },
    changed: emit,
  });

  function rebuild(): void {
    const source = presses.activeSource();
    snapshot = buildLearnSnapshot({
      view,
      lessons,
      progress: progress.get(),
      lessonLengths: deps.lessonLengths,
      persistence: progress.persistence(),
      sequence: keyer.sequence,
      announcement,
      activeSource: source,
      timing: session.effective(source ?? "keyboard"),
      now: presses.now(),
      pressStartedAt: presses.pressStartedAt(),
    });
  }

  function emit(): void {
    rebuild();
    for (const listener of [...listeners]) listener();
  }

  if (view.kind === "guide") announce(guideInstruction(0));
  else if (view.kind === "list") showList(view.index);
  rebuild();

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    start() {
      presses.start();
      emit();
    },
    stop: () => presses.stop(),
    onAlarm(listener) {
      alarmListeners.add(listener);
      return () => {
        alarmListeners.delete(listener);
      };
    },
    onLeave(listener) {
      leaveListeners.add(listener);
      return () => {
        leaveListeners.delete(listener);
      };
    },
  };
}
