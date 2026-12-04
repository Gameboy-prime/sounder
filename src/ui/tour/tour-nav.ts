/**
 * Tour navigator: which of the four cards shows, and where each gesture leads. Pure: no React,
 * no DOM, no clock, and nothing from speech, state or the app shell.
 *
 * Switch path (one-switch.md): tap shows the next card, hold skips the rest, long hold goes
 * back one card. Nothing advances on a timer. The last card's tap and the skip leave the tour;
 * the first card's long hold leaves it the other way, so there is always a way back and a way
 * out from every card.
 *
 * Two ways in. The first-run tour comes after the first press on a new device and leads on to
 * the Welcome choices; its way back is the Welcome screen. "How it works" in the More list
 * replays it, and both of its ways out return to Compose.
 */

import { TOUR_CARD_COUNT, cardAnnouncement } from "./tour-cards";
import type { PressWords } from "../shared/keyboard-detection";

export type TourMode = "first-run" | "replay";

export interface TourState {
  /** 0 to 3. */
  readonly card: number;
  readonly mode: TourMode;
}

/** Tap, hold and long hold, in the tour's words. */
export type TourGesture = "next" | "skip" | "back";

export type TourExit =
  /** First run: show the Welcome choices. */
  | { readonly type: "choices" }
  /** First run: back to the Welcome screen, where the demonstration starts again. */
  | { readonly type: "welcome" }
  /** Replay: return to Compose. */
  | { readonly type: "compose" };

export interface TourResult {
  readonly state: TourState;
  /** Set when the tour leaves itself; null while it stays on a card. */
  readonly exit: TourExit | null;
  /** What to say once because the card changed, or null. */
  readonly announce: string | null;
}

export const FIRST_CARD = 0;
export const LAST_CARD = TOUR_CARD_COUNT - 1;

/** The tour at `card` (the first by default; the Welcome choices' Back returns to the last). */
export function tourStart(mode: TourMode, card: number = FIRST_CARD): TourState {
  return { card: Math.min(LAST_CARD, Math.max(FIRST_CARD, card)), mode };
}

function leave(state: TourState, exit: TourExit): TourResult {
  return { state, exit, announce: null };
}

function showCard(state: TourState, card: number, press?: PressWords): TourResult {
  return { state: { ...state, card }, exit: null, announce: cardAnnouncement(card, press) };
}

const forwardExit = (mode: TourMode): TourExit =>
  mode === "first-run" ? { type: "choices" } : { type: "compose" };

const backwardExit = (mode: TourMode): TourExit =>
  mode === "first-run" ? { type: "welcome" } : { type: "compose" };

/** `press` names the control in the announcement of the card that shows (the space bar by default). */
export function tourReduce(state: TourState, gesture: TourGesture, press?: PressWords): TourResult {
  switch (gesture) {
    case "next":
      return state.card < LAST_CARD
        ? showCard(state, state.card + 1, press)
        : leave(state, forwardExit(state.mode));
    case "skip":
      return leave(state, forwardExit(state.mode));
    case "back":
      return state.card > FIRST_CARD
        ? showCard(state, state.card - 1, press)
        : leave(state, backwardExit(state.mode));
  }
}
