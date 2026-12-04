import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { SUPPORTED_CHARS, encode } from "../../engine";
import type { Element } from "../../engine";
import { MorseTree } from "./MorseTree";
import { litPath, pathKey } from "./tree-paths";

afterEach(cleanup);

function litKeys(container: HTMLElement): string[] {
  return [...container.querySelectorAll('[data-testid="tree-node"][data-lit="true"]')]
    .map((n) => n.getAttribute("data-path") ?? "")
    .sort();
}

describe("MorseTree", () => {
  it("lights exactly the path of every code in the table", () => {
    let checked = 0;
    for (const char of SUPPORTED_CHARS) {
      const code = encode(char)[0] as Element[];
      const { container, unmount } = render(<MorseTree sequence={code} />);
      const expected = litPath(code).map(pathKey).sort();
      expect(litKeys(container), `code for ${char}`).toEqual(expected);
      unmount();
      checked++;
    }
    expect(checked).toBeGreaterThanOrEqual(50);
  });

  it("draws the root and every letter, and leaves unused slots empty", () => {
    const { container } = render(<MorseTree sequence={[]} />);
    const nodes = container.querySelectorAll('[data-testid="tree-node"]');
    // The root and the 26 letters on the four base levels. The four slots on level four
    // that hold no letter are drawn as faint ticks, not as nodes.
    expect(nodes).toHaveLength(1 + 2 + 4 + 8 + 12);
    expect(container.querySelectorAll("[data-tick]")).toHaveLength(4);
    const e = container.querySelector('[data-path="."]');
    expect(e?.textContent).toBe("E");
    const t = container.querySelector('[data-path="-"]');
    expect(t?.textContent).toBe("T");
  });

  it("draws a caption in the top-left corner and dotted and dashed branches", () => {
    const { container, getByTestId } = render(<MorseTree sequence={[]} />);
    expect(getByTestId("tree-legend").textContent).toMatch(/^dot ←\s+→ dash$/);
    expect(getByTestId("tree-legend").getAttribute("text-anchor")).toBe("start");
    expect(container.querySelectorAll(".tree-edge--dot").length).toBeGreaterThan(0);
    expect(container.querySelectorAll(".tree-edge--dash").length).toBeGreaterThan(0);
  });

  it("draws the lit path at least twice as thick as an unlit branch, and the current node filled", () => {
    const { container } = render(<MorseTree sequence={["dot", "dash"]} />);
    const width = (selector: string) =>
      Number(container.querySelector(selector)?.getAttribute("stroke-width"));
    expect(width('[data-edge=".-"]')).toBeGreaterThanOrEqual(2 * width('[data-edge="-"]'));
    expect(container.querySelector('[data-path=".-"]')?.getAttribute("class")).toContain(
      "is-current",
    );
    expect(container.querySelectorAll(".is-current")).toHaveLength(1);
  });

  it("draws every base level at 320, 360, 390 and 1280 px", () => {
    const original = Element.prototype.getBoundingClientRect;
    try {
      for (const width of [320, 360, 390, 1280]) {
        Element.prototype.getBoundingClientRect = () => ({
          width,
          height: 200,
          top: 0,
          left: 0,
          right: width,
          bottom: 200,
          x: 0,
          y: 0,
          toJSON: () => ({}),
        });
        const { container, unmount } = render(<MorseTree sequence={[]} />);
        expect(container.querySelector("svg")?.getAttribute("viewBox")?.split(" ")[2]).toBe(
          String(width),
        );
        for (const level of [1, 2, 3, 4]) {
          const onLevel = [
            ...container.querySelectorAll('[data-testid="tree-node"].has-letter'),
          ].filter((n) => (n.getAttribute("data-path") ?? "").length === level);
          expect(onLevel.length, `level ${level} at ${width}`).toBeGreaterThan(0);
        }
        unmount();
      }
    } finally {
      Element.prototype.getBoundingClientRect = original;
    }
  });

  it("puts a dot to the left and a dash to the right", () => {
    const { container } = render(<MorseTree sequence={[]} />);
    const x = (path: string) =>
      Number(container.querySelector(`[data-path="${path}"] circle`)?.getAttribute("cx"));
    expect(x(".")).toBeLessThan(x(""));
    expect(x("-")).toBeGreaterThan(x(""));
    expect(x("..")).toBeLessThan(x(".-"));
  });

  it("emphasises the two possible next letters", () => {
    const { container } = render(<MorseTree sequence={["dot", "dot"]} />);
    const next = [...container.querySelectorAll('[data-next="true"]')].map((n) => n.textContent);
    expect(next.sort()).toEqual(["S", "U"]);
  });

  it("shows the next level for the current branch only when deeper than four", () => {
    const base = render(<MorseTree sequence={["dot", "dot", "dot"]} />).container.querySelectorAll(
      '[data-testid="tree-node"]',
    ).length;
    cleanup();
    const deep = render(<MorseTree sequence={["dot", "dot", "dot", "dot"]} />).container;
    const count = deep.querySelectorAll('[data-testid="tree-node"]').length;
    expect(count).toBeGreaterThan(base);
    expect(count).toBeLessThanOrEqual(base + 2 + 0);
    expect(deep.querySelector('[data-path="....."]')?.textContent).toBe("5");
  });

  it("marks an unmatched path with text and a dashed line, not colour alone", () => {
    const { container, getByRole } = render(<MorseTree sequence={Array<Element>(7).fill("dot")} />);
    expect(container.querySelector("svg")?.getAttribute("data-unmatched")).toBe("true");
    expect(container.textContent).toContain("not a letter");
    expect(container.querySelector(".tree-edge.is-unmatched")).not.toBeNull();
    expect(getByRole("img").getAttribute("aria-label")).toContain("not a letter");
  });

  it("has an accessible name that says the path and the next letters", () => {
    const { getByRole } = render(<MorseTree sequence={["dot"]} />);
    const label = getByRole("img").getAttribute("aria-label") ?? "";
    expect(label).toContain("Path dot");
    expect(label).toContain("dot for I");
    expect(label).toContain("dash for A");
  });

  it("is an SVG whose viewBox is the layout's width and height, so labels keep their size", () => {
    const { container } = render(<MorseTree sequence={[]} />);
    const box =
      container.querySelector("svg")?.getAttribute("viewBox")?.split(" ").map(Number) ?? [];
    expect(box[0]).toBe(0);
    expect(box[1]).toBe(0);
    expect(box[2]).toBeGreaterThanOrEqual(320);
    expect(box[3]).toBeGreaterThan(100);
  });
});
