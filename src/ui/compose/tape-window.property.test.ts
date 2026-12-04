import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { TapeEntry } from "../../compose";
import type { Element } from "../../engine";
import { visibleTapeGroups } from "./tape-window";

const WINDOW_MS = 8000;

type Close = "letter" | "command" | "rejected";

interface Keying {
  readonly elements: readonly Element[];
  readonly close: Close;
  readonly spaceBefore: boolean;
  /** The time from each entry of this letter to the next, in ms. */
  readonly gaps: readonly number[];
}

/** One letter as the operator keyed it: its elements, what closed it, and the pauses around. */
const keying: fc.Arbitrary<Keying> = fc.record({
  elements: fc.array(fc.constantFrom<Element>("dot", "dash"), { minLength: 1, maxLength: 6 }),
  close: fc.constantFrom<Close>("letter", "command", "rejected"),
  spaceBefore: fc.boolean(),
  gaps: fc.array(fc.integer({ min: 1, max: 3000 }), { minLength: 7, maxLength: 7 }),
});
const session = fc.array(keying, { maxLength: 12 });
const now = fc.integer({ min: 0, max: 120_000 });

interface Keyed {
  readonly key: number;
  readonly elements: readonly Element[];
  readonly newest: number;
}

/** Builds the tape entries the composer would, remembering what each letter was keyed with. */
function keyIt(letters: readonly Keying[]): { entries: TapeEntry[]; keyed: Keyed[] } {
  const entries: TapeEntry[] = [];
  const keyed: Keyed[] = [];
  let clock = 0;
  for (const letter of letters) {
    const next = (): number => (clock += letter.gaps[entries.length % letter.gaps.length] ?? 1);
    if (letter.spaceBefore && keyed.length > 0) entries.push({ kind: "space", timestamp: next() });
    const key = entries.length;
    letter.elements.forEach((element, i) =>
      entries.push({ kind: "element", element, position: i + 1, timestamp: next() }),
    );
    const timestamp = next();
    if (letter.close === "letter") entries.push({ kind: "letter", letter: "E", timestamp });
    else if (letter.close === "command")
      entries.push({ kind: "command", command: "cmd:space", timestamp });
    else entries.push({ kind: "rejected", sequence: letter.elements, timestamp });
    keyed.push({ key, elements: letter.elements, newest: timestamp });
  }
  return { entries, keyed };
}

describe("visibleTapeGroups", () => {
  // Feature: first-impressions, Property 17: The tape window keeps whole recent letters
  it("Property 17: keeps exactly the letters whose newest entry is within 8000 ms of now, in order", () => {
    fc.assert(
      fc.property(session, now, (letters, at) => {
        const { entries, keyed } = keyIt(letters);
        const expected = keyed
          .filter((k) => k.newest <= at && at - k.newest <= WINDOW_MS)
          .map((k) => k.key);
        expect(visibleTapeGroups(entries, at).map((group) => group.key)).toEqual(expected);
      }),
      { numRuns: 300 },
    );
  });

  // Feature: first-impressions, Property 18: A letter's label never shows without its marks
  it("Property 18: every visible group with a label has all the elements it was keyed with", () => {
    fc.assert(
      fc.property(session, now, (letters, at) => {
        const { entries, keyed } = keyIt(letters);
        for (const group of visibleTapeGroups(entries, at)) {
          const original = keyed.find((k) => k.key === group.key);
          expect(original).toBeDefined();
          expect(group.elements).toEqual(original?.elements);
        }
      }),
      { numRuns: 300 },
    );
  });
});

describe("visibleTapeGroups on a letter that straddles the edge of the window", () => {
  it("shows a letter's old marks with its recent label, never the label alone", () => {
    const entries: TapeEntry[] = [
      { kind: "element", element: "dot", position: 1, timestamp: 1000 },
      { kind: "element", element: "dot", position: 2, timestamp: 9000 },
      { kind: "letter", letter: "I", timestamp: 9500 },
    ];
    const [group] = visibleTapeGroups(entries, 9600);
    expect(group?.letter).toBe("I");
    expect(group?.elements).toEqual(["dot", "dot"]);
  });

  it("shows nothing of a letter once its label is out of the window", () => {
    const entries: TapeEntry[] = [
      { kind: "element", element: "dot", position: 1, timestamp: 0 },
      { kind: "letter", letter: "E", timestamp: 100 },
    ];
    expect(visibleTapeGroups(entries, 9000)).toEqual([]);
  });
});
