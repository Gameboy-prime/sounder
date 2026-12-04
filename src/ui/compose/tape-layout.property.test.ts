import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Element } from "../../engine";
import { TAPE_METRICS, layoutTape } from "./tape-layout";
import type { TapeLetter } from "./tape-layout";

const element = fc.constantFrom<Element>("dot", "dash");
const letter = fc.record({
  elements: fc.array(element, { minLength: 1, maxLength: 6 }),
  startsWord: fc.boolean(),
  /** A label of any width: a letter, or a command such as "delete word". */
  labelWidth: fc.integer({ min: 0, max: 300 }),
});
const message = fc.array(letter, { minLength: 1, maxLength: 30 });

const { elementGap, letterGap, wordGap, labelWidth } = TAPE_METRICS;

describe("layoutTape", () => {
  // Feature: first-impressions, Property 14: The tape never overlaps its marks and centres each label
  it("Property 14: no two marks or labels overlap, and each label is centred within its own marks", () => {
    fc.assert(
      fc.property(message, (letters) => {
        const placed = layoutTape(letters);
        expect(placed).toHaveLength(letters.length);
        const marks = placed.flatMap((p) => p.marks);
        for (let i = 1; i < marks.length; i++) {
          const before = marks[i - 1];
          const after = marks[i];
          if (!before || !after) throw new Error("marks are missing");
          expect(after.left).toBeGreaterThanOrEqual(before.left + before.width + elementGap - 1e-9);
        }
        for (const [i, p] of placed.entries()) {
          const half = (letters[i]?.labelWidth ?? 0) / 2;
          expect(p.labelCentre - half).toBeGreaterThanOrEqual(p.left - 1e-9);
          expect(p.labelCentre + half).toBeLessThanOrEqual(p.left + p.width + 1e-9);
          const first = p.marks[0];
          const last = p.marks[p.marks.length - 1];
          if (!first || !last) throw new Error("a letter has no marks");
          expect(p.labelCentre).toBeGreaterThanOrEqual(first.left);
          expect(p.labelCentre).toBeLessThanOrEqual(last.left + last.width);
        }
        for (let i = 1; i < placed.length; i++) {
          const before = placed[i - 1];
          const after = placed[i];
          if (!before || !after) throw new Error("letters are missing");
          expect(after.labelCentre - before.labelCentre).toBeGreaterThanOrEqual(labelWidth);
          // Labels of any real width keep clear of each other.
          const beforeEdge = before.labelCentre + (letters[i - 1]?.labelWidth ?? 0) / 2;
          const afterEdge = after.labelCentre - (letters[i]?.labelWidth ?? 0) / 2;
          expect(afterEdge).toBeGreaterThanOrEqual(beforeEdge);
        }
      }),
      { numRuns: 200 },
    );
  });

  // Feature: first-impressions, Property 15: The tape's gaps grow from element to letter to word
  it("Property 15: the gap is one unit within a letter, more between letters, more between words", () => {
    fc.assert(
      fc.property(message, (letters) => {
        const placed = layoutTape(letters);
        for (let i = 1; i < placed.length; i++) {
          const before = placed[i - 1];
          const after = placed[i];
          const spaced = letters[i]?.startsWord ?? false;
          if (!before || !after) throw new Error("letters are missing");
          const gap = after.left - (before.left + before.width);
          expect(gap).toBeCloseTo(spaced ? wordGap : letterGap, 6);
        }
        expect(elementGap).toBeLessThan(letterGap);
        expect(letterGap).toBeLessThan(wordGap);
      }),
      { numRuns: 200 },
    );
  });

  // Feature: first-impressions, Property 16: The newest letter is centred on the print head
  it("Property 16: the newest letter is centred on the head", () => {
    fc.assert(
      fc.property(message, (letters) => {
        const newest = layoutTape(letters).at(-1);
        expect(newest ? newest.left + newest.width / 2 : NaN).toBeCloseTo(0, 6);
      }),
      { numRuns: 200 },
    );
  });
});

describe("layoutTape on the words an operator sees first", () => {
  const letters = (...codes: string[]): TapeLetter[] =>
    codes.map((code) => ({
      elements: [...code].map((c): Element => (c === "." ? "dot" : "dash")),
      startsWord: false,
    }));

  it("keeps the four dots of H clear of the two dots of I", () => {
    const [h, i] = layoutTape(letters("....", ".."));
    if (!h || !i) throw new Error("H and I are missing");
    const lastOfH = h.marks[h.marks.length - 1];
    const firstOfI = i.marks[0];
    expect((firstOfI?.left ?? 0) - ((lastOfH?.left ?? 0) + (lastOfH?.width ?? 0))).toBe(letterGap);
  });

  it("leaves a gap between the two dashes of M", () => {
    const [m] = layoutTape(letters("--"));
    const [a, b] = m?.marks ?? [];
    expect((b?.left ?? 0) - ((a?.left ?? 0) + (a?.width ?? 0))).toBe(elementGap);
  });

  it("puts the label I under its own two dots, not to their left", () => {
    const placed = layoutTape(letters("....", "..", "--"));
    const i = placed[1];
    const first = i?.marks[0];
    const last = i?.marks[1];
    const middle = ((first?.left ?? 0) + (last?.left ?? 0) + (last?.width ?? 0)) / 2;
    expect(i?.labelCentre).toBeCloseTo(middle, 6);
  });

  it("matches the mark sizes and head position in the stylesheet", () => {
    const css = readFileSync(join(process.cwd(), "src/ui/compose/compose.css"), "utf8");
    const px = (selector: RegExp) =>
      Number(/width: (\d+)px/.exec(selector.exec(css)?.[1] ?? "")?.[1]);
    expect(px(/\.tape \.mark--dot \{([^}]*)\}/)).toBe(TAPE_METRICS.dotWidth);
    expect(px(/\.tape \.mark--dash \{([^}]*)\}/)).toBe(TAPE_METRICS.dashWidth);
    // Changed in final-polish: the gap is the named size --tape-element-gap, set to the metric.
    expect(/\.tape \{([^}]*)\}/.exec(css)?.[1]).toContain(
      `--tape-element-gap: ${TAPE_METRICS.elementGap}px`,
    );
    expect(/\.tape \.marks__shapes \{([^}]*)\}/.exec(css)?.[1]).toContain(
      "gap: var(--tape-element-gap)",
    );
  });
});
