import { describe, expect, it } from "vitest";
import type { Element } from "../../engine";
import { MIN_FONT_SIZE, STROKE_ALLOWANCE, layoutTree } from "./tree-layout";
import type { LayoutNode, TreeLayout } from "./tree-layout";

const SOS: Element[] = ["dot", "dot", "dot", "dash", "dash", "dash", "dot", "dot", "dot"];

function firstOverlap(nodes: readonly LayoutNode[]): string | null {
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i] as LayoutNode;
      const b = nodes[j] as LayoutNode;
      if (Math.hypot(a.cx - b.cx, a.cy - b.cy) < a.r + b.r)
        return `${a.key || "root"} and ${b.key || "root"}`;
    }
  }
  return null;
}

function outside(layout: TreeLayout): string | null {
  for (const node of layout.nodes) {
    const reach = node.r + STROKE_ALLOWANCE;
    if (
      node.cx - reach < 0 ||
      node.cx + reach > layout.width ||
      node.cy - reach < 0 ||
      node.cy + reach > layout.height
    ) {
      return node.key || "root";
    }
  }
  return null;
}

const radiusAt = (layout: TreeLayout, level: number) =>
  layout.nodes.find((n) => n.level === level)?.r ?? 0;

describe("layoutTree", () => {
  it("never overlaps or leaves the bounds for any width from 320 to 1440 px", () => {
    for (let width = 320; width <= 1440; width++) {
      for (const sequence of [[], ["dot", "dash", "dot", "dash", "dot"], SOS] as Element[][]) {
        const layout = layoutTree(width, sequence);
        expect(firstOverlap(layout.nodes), `overlap at ${width}`).toBeNull();
        expect(outside(layout), `outside at ${width}`).toBeNull();
      }
    }
    // 1,121 widths x 3 sequences: fast alone, but it can pass Vitest's 5 s default
    // under a full parallel run, so it gets a longer timeout. What it checks is unchanged.
  }, 30_000);

  it("uses radii of about 17, 15, 13 and 11 px at 390 px", () => {
    const layout = layoutTree(390, []);
    expect(radiusAt(layout, 1)).toBeCloseTo(17, 0);
    expect(radiusAt(layout, 2)).toBeCloseTo(15, 0);
    expect(radiusAt(layout, 3)).toBeCloseTo(13, 0);
    expect(radiusAt(layout, 4)).toBeGreaterThanOrEqual(10);
    expect(radiusAt(layout, 4)).toBeLessThanOrEqual(11);
  });

  it("reads at 11 px or more on the base levels at 360 px", () => {
    const base = layoutTree(360, []).nodes.filter((n) => n.level >= 1);
    for (const node of base) expect(node.fontSize).toBeGreaterThanOrEqual(11);
    expect(MIN_FONT_SIZE).toBe(11);
  });

  it("keeps one height at one width while the base levels are drawn, and reserves nothing for the deep level", () => {
    const base = new Set(
      [[], ["dot"], ["dot", "dash"], ["dash", "dash", "dot"]].map(
        (s) => layoutTree(360, s as Element[]).height,
      ),
    );
    expect(base.size).toBe(1);
    const deep = layoutTree(360, SOS);
    expect(deep.height).toBeGreaterThan([...base][0] ?? 0);
  });

  it("draws the deep level below the lit node and inside the bounds", () => {
    const layout = layoutTree(360, ["dash", "dash", "dash", "dash"]);
    const lit = layout.nodes.find((n) => n.key === "----");
    const deep = layout.nodes.filter((n) => n.deep);
    expect(lit).toBeDefined();
    expect(deep.length).toBeGreaterThan(0);
    for (const node of deep) expect(node.cy).toBeGreaterThan((lit as LayoutNode).cy);
    expect(outside(layout)).toBeNull();
  });

  it("clamps a width outside 320 to 1440", () => {
    expect(layoutTree(100, []).width).toBe(320);
    expect(layoutTree(5000, []).width).toBe(1440);
    expect(layoutTree(Number.NaN, []).width).toBe(320);
  });
});
