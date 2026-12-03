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

  it("draws the root and four levels, with letters at the nodes", () => {
    const { container } = render(<MorseTree sequence={[]} />);
    const nodes = container.querySelectorAll('[data-testid="tree-node"]');
    expect(nodes).toHaveLength(1 + 2 + 4 + 8 + 16);
    const e = container.querySelector('[data-path="."]');
    expect(e?.textContent).toBe("E");
    const t = container.querySelector('[data-path="-"]');
    expect(t?.textContent).toBe("T");
  });

  it("puts a dot to the left and a dash to the right", () => {
    const { container } = render(<MorseTree sequence={[]} />);
    const x = (path: string) => Number(container.querySelector(`[data-path="${path}"] circle`)?.getAttribute("cx"));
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
    const base = render(<MorseTree sequence={["dot", "dot", "dot"]} />).container.querySelectorAll('[data-testid="tree-node"]').length;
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

  it("is an SVG sized to a 360 unit viewBox so labels stay at least 12 px at 360 px wide", () => {
    const { container } = render(<MorseTree sequence={[]} />);
    expect(container.querySelector("svg")?.getAttribute("viewBox")).toBe("0 0 360 150");
  });
});
