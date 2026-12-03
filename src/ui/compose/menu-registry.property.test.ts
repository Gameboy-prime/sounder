import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { buildMenuItems } from "./menu-registry";
import type { MenuItem } from "./menu-registry";

const itemsArb = fc
  .array(fc.integer({ min: 0, max: 5 }), { maxLength: 20 })
  .map((orders): MenuItem[] => orders.map((order, i) => ({ id: `item-${i}`, label: `Item ${i}`, order, action: () => {} })));

describe("buildMenuItems", () => {
  // Feature: compose-screen, Property 19: The Action_Menu list matches the registry, ordered and extensible
  it("Property 19: contains exactly the registry, sorted by order with ties in input order", () => {
    fc.assert(
      fc.property(itemsArb, (items) => {
        const built = buildMenuItems(items);
        expect(built).toHaveLength(items.length);
        expect(new Set(built.map((i) => i.id))).toEqual(new Set(items.map((i) => i.id)));
        for (let i = 1; i < built.length; i++) {
          const a = built[i - 1] as MenuItem;
          const b = built[i] as MenuItem;
          expect(a.order).toBeLessThanOrEqual(b.order);
          if (a.order === b.order) {
            expect(items.indexOf(a)).toBeLessThan(items.indexOf(b));
          }
        }
      }),
      { numRuns: 300 },
    );
  });

  it("Property 19: adding an item inserts it at its order without reordering the rest", () => {
    fc.assert(
      fc.property(itemsArb, fc.integer({ min: 0, max: 5 }), (items, order) => {
        const extra: MenuItem = { id: "extra", label: "Extra", order, action: () => {} };
        const before = buildMenuItems(items).map((i) => i.id);
        const after = buildMenuItems([...items, extra]).map((i) => i.id);
        expect(after.filter((id) => id !== "extra")).toEqual(before);
        const position = after.indexOf("extra");
        const built = buildMenuItems([...items, extra]);
        for (const item of built.slice(0, position)) expect(item.order).toBeLessThanOrEqual(order);
        for (const item of built.slice(position + 1)) expect(item.order).toBeGreaterThanOrEqual(order);
      }),
      { numRuns: 300 },
    );
  });
});
