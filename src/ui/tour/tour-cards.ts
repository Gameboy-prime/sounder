/**
 * The words of the four tour cards: one headline and one or two short lines each. Plain
 * sentences in sentence case, no exclamation marks and no jargon (design-language.md).
 *
 * Card 2 names the control the operator presses ("Press the space bar once for E", "Touch the
 * key once for E"), so it takes the words of the device in use from `pressWords`; the other
 * cards name no control.
 *
 * Card 4 names the hold meter's Menu zone, not a number of seconds, because the long hold is
 * the operator's own setting and adaptive timing moves it.
 *
 * Plain data. No React, no DOM.
 */

import { DEFAULT_PRESS_CONTROL, pressWords } from "../shared/keyboard-detection";
import type { PressWords } from "../shared/keyboard-detection";

export interface TourCard {
  readonly headline: string;
  readonly lines: readonly string[];
}

const CARD_BUILDERS: readonly ((press: PressWords) => TourCard)[] = [
  () => ({
    headline: "One switch. A whole voice.",
    lines: [
      "Sounder is for people who cannot speak but can make one reliable movement: a finger, a nod, a breath.",
      "That one movement is enough to write anything and say it aloud.",
    ],
  }),
  (press) => ({
    headline: "Tap for a dot. Hold for a dash.",
    lines: [
      `${press.press} once for E. Hold it down for T.`,
      "A dot goes left, a dash goes right.",
    ],
  }),
  () => ({
    headline: "Pause, and the letter appears.",
    lines: [
      "Stop for a moment to finish a letter, and a little longer to finish a word.",
      "Sounder suggests the rest of the word, so you rarely key all of it.",
    ],
  }),
  () => ({
    headline: "Hold longer for the menu.",
    lines: [
      "Keep holding until the meter reaches Menu, and the menu opens.",
      "Speak says your message aloud. Phrases has ready-made sentences. Keying SOS raises the alarm.",
    ],
  }),
];

export const TOUR_CARD_COUNT = CARD_BUILDERS.length;

const DEFAULT_WORDS = pressWords(DEFAULT_PRESS_CONTROL);

/** The card, with the control named in the words of `press` (the space bar by default). */
export function tourCard(card: number, press: PressWords = DEFAULT_WORDS): TourCard | undefined {
  return CARD_BUILDERS[card]?.(press);
}

/** The cards as the space bar reads them, for tests that check every card's shape. */
export const TOUR_CARDS: readonly TourCard[] = CARD_BUILDERS.map((build) => build(DEFAULT_WORDS));

/** What a screen reader hears when a card shows: its place, its headline, then its lines. */
export function cardAnnouncement(card: number, press: PressWords = DEFAULT_WORDS): string {
  const content = tourCard(card, press);
  if (!content) return "";
  return `${card + 1} of ${TOUR_CARD_COUNT}. ${content.headline} ${content.lines.join(" ")}`;
}
