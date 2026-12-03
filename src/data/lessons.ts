/**
 * The six lessons: letters introduced by how often they are used in English, each followed by two
 * practice words that use only letters taught so far (settings-and-learn Requirement 26).
 *
 * Every practice word is in the bundled word list, except Lesson 1's "et": E and T make only one
 * real word ("tee"), so the second practice item is a drilling pair, marked as such.
 */

export interface PracticeItem {
  readonly text: string;
  /** "word" is in the bundled word list; "pair" is a drill of two letters. */
  readonly kind: "word" | "pair";
}

export interface LessonDefinition {
  /** 1 to 6. */
  readonly number: number;
  readonly letters: readonly string[];
  readonly practice: readonly [PracticeItem, PracticeItem];
}

const word = (text: string): PracticeItem => ({ text, kind: "word" });

export const LESSONS: readonly LessonDefinition[] = [
  { number: 1, letters: ["E", "T"], practice: [word("tee"), { text: "et", kind: "pair" }] },
  { number: 2, letters: ["A", "O", "I", "N"], practice: [word("note"), word("nine")] },
  { number: 3, letters: ["S", "H", "R", "D"], practice: [word("heard"), word("said")] },
  { number: 4, letters: ["L", "U", "C", "M"], practice: [word("come"), word("much")] },
  { number: 5, letters: ["W", "F", "G", "Y", "P", "B"], practice: [word("would"), word("about")] },
  { number: 6, letters: ["V", "K", "J", "X", "Q", "Z"], practice: [word("have"), word("like")] },
];
