import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Element } from "../../engine";
import { MIN_FONT_SIZE, STROKE_ALLOWANCE, layoutTree } from "./tree-layout";
import type { LayoutNode } from "./tree-layout";

const widthArb = fc.integer({ min: 320, max: 1440 });
const sequenceArb = fc.array(fc.constantFrom<Element>("dot", "dash"), {
  minLength: 0,
  maxLength: 9,
});

function overlapping(nodes: readonly LayoutNode[]): [LayoutNode, LayoutNode] | null {
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i] as LayoutNode;
      const b = nodes[j] as LayoutNode;
      if (Math.hypot(a.cx - b.cx, a.cy - b.cy) < a.r + b.r) return [a, b];
    }
  }
  return null;
}

describe("layoutTree properties", () => {
  // Feature: compose-design-pass, Property 1: Nodes never overlap
  it("Property 1: no two node circles overlap", () => {
    fc.assert(
      fc.property(widthArb, sequenceArb, (width, sequence) => {
        const pair = overlapping(layoutTree(width, sequence).nodes);
        expect(pair && [pair[0].key, pair[1].key, pair[0].level, pair[1].level]).toBeNull();
      }),
      { numRuns: 300 },
    );
  });

  // Feature: compose-design-pass, Property 2: Nodes stay inside the tree's bounds
  it("Property 2: every node, with its stroke, lies inside the layout", () => {
    fc.assert(
      fc.property(widthArb, sequenceArb, (width, sequence) => {
        const layout = layoutTree(width, sequence);
        for (const node of layout.nodes) {
          const reach = node.r + STROKE_ALLOWANCE;
          expect(node.cx - reach).toBeGreaterThanOrEqual(0);
          expect(node.cx + reach).toBeLessThanOrEqual(layout.width);
          expect(node.cy - reach).toBeGreaterThanOrEqual(0);
          expect(node.cy + reach).toBeLessThanOrEqual(layout.height);
        }
      }),
      { numRuns: 300 },
    );
  });

  // Feature: compose-design-pass, Property 3: Radius never grows with depth
  it("Property 3: a deeper node never has a larger radius", () => {
    fc.assert(
      fc.property(widthArb, sequenceArb, (width, sequence) => {
        const nodes = layoutTree(width, sequence).nodes.filter((node) => node.level >= 1);
        for (const a of nodes) {
          for (const b of nodes) {
            if (a.level < b.level) expect(b.r).toBeLessThanOrEqual(a.r);
          }
        }
      }),
      { numRuns: 200 },
    );
  });

  // Feature: compose-design-pass, Property 4: Layout is deterministic
  it("Property 4: the same inputs give the same layout", () => {
    fc.assert(
      fc.property(widthArb, sequenceArb, (width, sequence) => {
        expect(layoutTree(width, [...sequence])).toEqual(layoutTree(width, sequence));
      }),
      { numRuns: 100 },
    );
  });

  // Changed in first-impressions: the height is one value per width and depth class (the four
  // base levels, or the base levels with the deep level below), because no height is reserved
  // for digits and punctuation while they are not drawn.
  it("keeps one height per width and depth class", () => {
    fc.assert(
      fc.property(widthArb, sequenceArb, sequenceArb, (width, a, b) => {
        const first = layoutTree(width, a);
        const second = layoutTree(width, b);
        const deep = (layout: typeof first) => layout.nodes.some((node) => node.deep);
        if (deep(first) === deep(second)) expect(first.height).toBe(second.height);
        else
          expect(deep(first) ? first.height : second.height).toBeGreaterThan(
            deep(first) ? second.height : first.height,
          );
      }),
      { numRuns: 100 },
    );
  });

  // Feature: first-impressions, Property 13: The tree keeps every letter at the minimum size
  it("Property 13: every letter is at least the minimum size, at every width and sequence", () => {
    fc.assert(
      fc.property(widthArb, sequenceArb, (width, sequence) => {
        const layout = layoutTree(width, sequence);
        for (const node of layout.nodes) {
          if (node.level >= 1) expect(node.fontSize).toBeGreaterThanOrEqual(MIN_FONT_SIZE);
        }
        // The fourth row on a phone reads at 11 px or more, drawn inside the base area.
        if (width >= 380 && width <= 480) {
          const fourth = layout.nodes.filter((node) => node.level === 4 && !node.deep);
          for (const node of fourth) expect(node.fontSize).toBeGreaterThanOrEqual(11);
        }
      }),
      { numRuns: 300 },
    );
  });

  // Property 13: the caption in the corner is crossed by no node, edge or letter of the base tree.
  it("Property 13: the legend sits in the top-left corner, clear of the root's edges and nodes", () => {
    fc.assert(
      fc.property(widthArb, sequenceArb, (width, sequence) => {
        const layout = layoutTree(width, sequence);
        const legendRight = layout.legend.x + 76;
        const root = layout.nodes.find((node) => node.level === 0);
        expect(root).toBeDefined();
        // Left of the root, and above the first level so no node or edge is under it.
        expect(legendRight).toBeLessThan((root as LayoutNode).cx - (root as LayoutNode).r);
        for (const node of layout.nodes.filter((n) => n.level >= 1)) {
          const legendBottom = layout.legend.y + layout.legend.fontSize / 2;
          expect(node.cy - node.r).toBeGreaterThan(legendBottom);
        }
      }),
      { numRuns: 100 },
    );
  });
});
