import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Element } from "../../engine";
import { STROKE_ALLOWANCE, layoutTree } from "./tree-layout";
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

  it("keeps one height per width whatever the sequence", () => {
    fc.assert(
      fc.property(widthArb, sequenceArb, sequenceArb, (width, a, b) => {
        expect(layoutTree(width, a).height).toBe(layoutTree(width, b).height);
      }),
      { numRuns: 100 },
    );
  });
});
