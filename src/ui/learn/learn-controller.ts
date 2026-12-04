/**
 * Learn controller: the lesson list, the guided first minute and the lessons. It runs the real
 * keyer with the session's timing, so the operator learns on the same switch reading as
 * Compose, feeds the lesson engine, saves progress and publishes one immutable snapshot.
 *
 * Switch path (one-switch.md):
 *   - Lesson list and the end of the Guide: tap next, hold choose, long hold back.
 *   - Guide and lessons: tap is a dot, hold is a dash, long hold leaves (saving the position).
 *     SOS keyed as one unbroken sequence raises the alarm, as in Compose.
 * Nothing here runs on a timer: frames run only while the switch is down or a letter waits.
 */

import { keyWithSession } from "../../compose";
import { initialKeyerState, lessonReduce } from "../../engine";
import type { KeyerEvent, KeyerState, LessonEvent } from "../../engine";
import type { LessonDefinition } from "../../data";
import type { SwitchSource } from "../../input";
import { createAnnouncer, createEmitter } from "../shared/emitter";
import { scanGesture } from "../shared/scan-gesture";
import { createSwitchPresses } from "../shared/switch-presses";
import type { FinishedPress } from "../shared/switch-presses";
import { GUIDE_DONE, GUIDE_WORD, guidance, guideInstruction } from "./guide-steps";
import { lessonEventFor } from "./keyer-to-lesson";
import type { LearnController, LearnControllerDeps, LearnOpening } from "./learn-controller-types";
import { learnNavReduce } from "./learn-nav";
import type { LearnNavContext, LearnNavEffect } from "./learn-nav";
import {
  cardAfter,
  firstUnfinishedIndex,
  guideView,
  isKeying,
  keyingScreen,
  lessonCards,
  lessonView,
  withGuidance,
} from "./learn-views";
import type { GuideOpener, KeyingView, LearnView } from "./learn-views";
import { buildLearnSnapshot } from "./learn-snapshot";
import type { LearnSnapshot } from "./learn-snapshot";

export function createLearnController(
  deps: LearnControllerDeps,
  opening: LearnOpening,
): LearnController {
  const { session, sound, speaker, progress, lessons } = deps;
  const announcer = createAnnouncer();
  const changes = createEmitter();
  const alarms = createEmitter();
  const leaves = createEmitter();
  let view: LearnView =
    opening.kind === "guide" ? guideView(opening.from) : { kind: "list", index: firstUnfinished() };
  let keyer: KeyerState = freshKeyer();
  let snapshot: LearnSnapshot;

  function firstUnfinished(): number {
    return firstUnfinishedIndex(lessons, progress.get());
  }

  function freshKeyer(): KeyerState {
    const twoSwitch = deps.settings.getSettings().keyingMode === "two-switch";
    return initialKeyerState(twoSwitch ? { twoSwitch: true, dotSwitchId: "dot" } : undefined);
  }

  function navContext(): LearnNavContext {
    return { cards: lessonCards(lessons, progress.get(), deps.lessonLengths), lessons };
  }

  // ── entering views ──────────────────────────────────────────────────────

  function showList(index = firstUnfinished()): void {
    view = { kind: "list", index };
    const card = navContext().cards[index];
    announcer.announce(`Learn. ${card?.label ?? ""}`);
  }

  function announceTarget(current: KeyingView): void {
    const lesson = lessons.find((candidate) => candidate.number === current.state.lesson);
    const screen = keyingScreen(current, lesson);
    announcer.announce(
      screen.target ? `${screen.instruction} ${screen.target.words}` : screen.instruction,
    );
  }

  function openLesson(lesson: LessonDefinition): void {
    const next = lessonView(lesson, progress.get());
    view = next;
    keyer = freshKeyer();
    announceTarget(next);
  }

  function openGuide(from: GuideOpener): void {
    view = guideView(from);
    keyer = freshKeyer();
    announcer.announce(guideInstruction(0));
  }

  // ── lesson engine ───────────────────────────────────────────────────────

  function applyLesson(current: KeyingView, event: LessonEvent): void {
    const result = lessonReduce(current.state, event);
    let next: KeyingView = { ...current, state: result.state };
    view = next;
    for (const effect of result.effects) {
      switch (effect.type) {
        case "advance":
          keyer = freshKeyer();
          next = withGuidance(next, null);
          view = next;
          if (!result.state.finished && result.state.lesson !== null) {
            progress.savePosition(result.state.lesson, effect.position);
          }
          announceTarget(next);
          break;
        case "relight": {
          const target = current.state.targets[current.state.position];
          const text = target ? guidance(target, effect.committed) : "";
          next = withGuidance(next, text);
          view = next;
          announcer.announce(text);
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

  function finish(current: KeyingView): void {
    if (current.kind === "guide") {
      speaker.speak(GUIDE_WORD);
      view = { kind: "guide-end", from: current.from, index: 0 };
      announcer.announce(`${GUIDE_DONE} Start talking`);
      return;
    }
    const number = current.state.lesson;
    if (number === null) return;
    progress.markFinished(number);
    showList(cardAfter(lessons, number));
    announcer.announce(`Lesson ${number} done`);
  }

  function leaveKeying(current: KeyingView, position: number): void {
    if (current.kind === "guide") {
      if (current.from === "welcome") leaves.emit();
      else showList(0);
      return;
    }
    const number = current.state.lesson;
    if (number === null) return;
    if (!current.state.finished) progress.savePosition(number, position);
    showList(cardAfter(lessons, number));
  }

  // ── keyer ───────────────────────────────────────────────────────────────

  function runKeyer(event: KeyerEvent, source: SwitchSource): void {
    if (!isKeying(view)) return;
    const result = keyWithSession(session, keyer, event, source);
    keyer = result.keyer;
    for (const output of result.outputs) {
      const step = lessonEventFor(output);
      if (step === "alarm") alarms.emit();
      else if (step !== null) {
        if (step.cue === "letter") {
          sound.playLetterCommitted();
          deps.haptics.letterPulse(output.timestamp);
        } else if (step.cue === "rejected") {
          sound.playRejected();
        }
        if (isKeying(view)) applyLesson(view, step.event);
      }
      // A finished or left lesson takes no more outputs from this press.
      if (!isKeying(view)) break;
    }
  }

  // ── scan lists ──────────────────────────────────────────────────────────

  function carryOut(effect: LearnNavEffect): void {
    switch (effect.type) {
      case "announce":
        announcer.announce(effect.text);
        break;
      case "item-chosen":
        sound.playItemChosen();
        break;
      case "leave":
        leaves.emit();
        break;
      case "open-guide":
        openGuide("list");
        break;
      case "open-lesson":
        openLesson(effect.lesson);
        break;
      case "show-list":
        showList(effect.index);
        break;
    }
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
    const result = learnNavReduce(view, gesture, navContext());
    view = result.view;
    for (const effect of result.effects) carryOut(effect);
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
      if (isKeying(view)) {
        runKeyer({ type: "up", timestamp: press.upAt, switchId: press.switchId }, press.source);
      } else {
        onScanPress(press);
      }
    },
    onFrame(now) {
      runKeyer({ type: "tick", timestamp: now }, presses.activeSource() ?? "keyboard");
    },
    wantsFrames: () => isKeying(view) && keyer.sequence.length > 0,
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
      announcement: announcer.current(),
      activeSource: source,
      timing: session.effective(source ?? "keyboard"),
      now: presses.now(),
      pressStartedAt: presses.pressStartedAt(),
    });
  }

  function emit(): void {
    rebuild();
    changes.emit();
  }

  if (view.kind === "guide") announcer.announce(guideInstruction(0));
  else if (view.kind === "list") showList(view.index);
  rebuild();

  return {
    getSnapshot: () => snapshot,
    subscribe: changes.subscribe,
    start() {
      presses.start();
      emit();
    },
    stop: () => presses.stop(),
    onAlarm: alarms.subscribe,
    onLeave: leaves.subscribe,
  };
}
