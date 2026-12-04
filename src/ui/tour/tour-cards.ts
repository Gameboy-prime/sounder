/**
 * The words of the four tour cards: one headline and one or two short lines each. Plain
 * sentences in sentence case, no exclamation marks and no jargon (design-language.md).
 *
 * Card 4 names the hold meter's Menu zone, not a number of seconds, because the long hold is
 * the operator's own setting and adaptive timing moves it.
 *
 * Plain data. No React, no DOM.
 */

export interface TourCard {
  readonly headline: string;
  readonly lines: readonly string[];
}

export const TOUR_CARDS: readonly TourCard[] = [
  {
    headline: "One switch. A whole voice.",
    lines: [
      "Sounder is for people who cannot speak but can make one reliable movement: a finger, a nod, a breath.",
      "That one movement is enough to write anything and say it aloud.",
    ],
  },
  {
    headline: "Tap for a dot. Hold for a dash.",
    lines: [
      "This is Morse code. E is one tap. T is one hold.",
      "The tree shows where each press leads: a dot goes left, a dash goes right.",
    ],
  },
  {
    headline: "Pause, and the letter appears.",
    lines: [
      "Stop for a moment to finish a letter, and a little longer to finish a word.",
      "Sounder suggests the rest of the word, so you rarely key all of it.",
    ],
  },
  {
    headline: "Hold longer for the menu.",
    lines: [
      "Keep holding until the meter reaches Menu, and the menu opens.",
      "Speak says your message aloud. Phrases has ready-made sentences. Keying SOS raises the alarm.",
    ],
  },
];

export const TOUR_CARD_COUNT = TOUR_CARDS.length;

/** What a screen reader hears when a card shows: its place, its headline, then its lines. */
export function cardAnnouncement(card: number): string {
  const content = TOUR_CARDS[card];
  if (!content) return "";
  return `${card + 1} of ${TOUR_CARD_COUNT}. ${content.headline} ${content.lines.join(" ")}`;
}
