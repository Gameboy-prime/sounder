/**
 * Tour controller: connects the switch to the tour navigator and plays each card's
 * illustration. Plain TypeScript on the shared press, emitter, announcer and gesture helpers;
 * `useTourController` wraps it for React.
 *
 * Switch path (one-switch.md): tap shows the next card, hold skips to what comes next, long
 * hold goes back one card. In two-switch mode the dot switch is a tap and the dash switch is a
 * hold, and a long hold on either goes back. Nothing advances on a timer: the only timer is the
 * illustration, which plays once when a card shows and then rests.
 *
 * Scan order: none. There is no list; the brass key is the switch itself.
 *
 * Frames run only while the current illustration plays. They stop when it rests on its complete
 * frame, and never run under reduced motion, where each illustration is its complete frame.
 */

import type { EffectiveTiming } from "../../engine";
import type { SwitchSource } from "../../input";
import type { SceneFrame } from "../shared/demo-timeline";
import { createAnnouncer, createEmitter } from "../shared/emitter";
import type { LiveAnnouncement } from "../shared/announce";
import { DEFAULT_PRESS_CONTROL, pressWords } from "../shared/keyboard-detection";
import type { PressControlSource } from "../shared/keyboard-detection";
import { scanGesture } from "../shared/scan-gesture";
import type { ScanScreenDeps } from "../shared/scan-screen-controller";
import { createSwitchPresses } from "../shared/switch-presses";
import type { FinishedPress } from "../shared/switch-presses";
import { ILLUSTRATIONS } from "./illustrations";
import { cardAnnouncement } from "./tour-cards";
import { tourReduce, tourStart } from "./tour-nav";
import type { TourExit, TourGesture, TourMode, TourState } from "./tour-nav";

export const TOUR_TITLE = "How Sounder works";

export interface TourControllerDeps extends ScanScreenDeps {
  /** Read on every frame and when a card shows. */
  readonly reducedMotion: () => boolean;
  /** Names what the operator presses, for the second card. Absent means the space bar. */
  readonly pressControl?: PressControlSource;
}

export interface TourSnapshot {
  readonly card: number;
  readonly mode: TourMode;
  /** The current card's illustration, as drawn now. */
  readonly frame: SceneFrame;
  readonly announcement: LiveAnnouncement;
  readonly activeSource: SwitchSource | null;
  readonly timing: EffectiveTiming;
  /** Clock time at the last event or frame, for the hold meter. */
  readonly now: number;
  readonly pressStartedAt: number | null;
}

export interface TourController {
  getSnapshot(): TourSnapshot;
  subscribe(listener: () => void): () => void;
  start(): void;
  stop(): void;
  /** The tour leaves itself: on the last card, on a hold, or on a long hold on the first card. */
  onExit(listener: (exit: TourExit) => void): () => void;
}

export interface TourOptions {
  readonly mode: TourMode;
  /** The card to open on; the first by default. */
  readonly card?: number;
}

export function createTourController(
  deps: TourControllerDeps,
  options: TourOptions,
): TourController {
  let state: TourState = tourStart(options.mode, options.card);
  /** The words of the control in use now, for the cards that name it. */
  const words = (source: SwitchSource | null) =>
    pressWords(deps.pressControl?.(source) ?? DEFAULT_PRESS_CONTROL);
  const announcer = createAnnouncer(
    `${TOUR_TITLE}. ${cardAnnouncement(state.card, words(deps.hub.getFirstSource()))}`,
  );
  const changes = createEmitter();
  const exits = createEmitter<TourExit>();
  /** When the current card's illustration began, on the injected clock. */
  let cardShownAt = deps.clock.now();
  let frame: SceneFrame = openingFrame(state.card);
  let snapshot: TourSnapshot;

  function illustration(card: number) {
    const found = ILLUSTRATIONS[card];
    if (!found) throw new Error(`The tour has no illustration for card ${card}.`);
    return found.timeline;
  }

  function openingFrame(card: number): SceneFrame {
    const timeline = illustration(card);
    return deps.reducedMotion() ? timeline.completedFrame : timeline.frameAt(0);
  }

  const playing = () =>
    !deps.reducedMotion() && deps.clock.now() - cardShownAt < illustration(state.card).playMs;

  function showCard(): void {
    cardShownAt = deps.clock.now();
    frame = openingFrame(state.card);
  }

  function onPress(press: FinishedPress): void {
    const gesture = scanGesture(
      press.upAt - press.downAt,
      deps.session.effective(press.source),
      deps.settings.getSettings().keyingMode === "two-switch",
      press.switchId,
    );
    const mapped: TourGesture | null =
      gesture === "next"
        ? "next"
        : gesture === "choose"
          ? "skip"
          : gesture === "back"
            ? "back"
            : null;
    if (mapped === null) return;
    if (mapped === "skip") deps.sound.playItemChosen();
    const result = tourReduce(state, mapped, words(press.source));
    if (result.exit) {
      exits.emit(result.exit);
      return;
    }
    state = result.state;
    showCard();
    if (result.announce !== null) announcer.announce(result.announce);
  }

  const presses = createSwitchPresses(deps, {
    onPress,
    onFrame(now) {
      const timeline = illustration(state.card);
      frame = deps.reducedMotion()
        ? timeline.completedFrame
        : timeline.frameAt(Math.min(now - cardShownAt, timeline.playMs));
    },
    wantsFrames: playing,
    changed: emit,
  });

  function rebuild(): void {
    const source = presses.activeSource();
    snapshot = {
      card: state.card,
      mode: state.mode,
      frame,
      announcement: announcer.current(),
      activeSource: source,
      timing: deps.session.effective(source ?? "keyboard"),
      now: presses.now(),
      pressStartedAt: presses.pressStartedAt(),
    };
  }

  function emit(): void {
    rebuild();
    changes.emit();
  }

  rebuild();

  return {
    getSnapshot: () => snapshot,
    subscribe: changes.subscribe,
    start() {
      cardShownAt = deps.clock.now();
      frame = openingFrame(state.card);
      presses.start();
      emit();
      presses.schedule();
    },
    stop: () => presses.stop(),
    onExit: exits.subscribe,
  };
}
