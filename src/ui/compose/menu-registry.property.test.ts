import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { scanReduce } from "../../engine";
import {
  alarmMenuItems,
  buildMenuItems,
  coreMenuItems,
  phrasesMenuItems,
  suggestionMenuItems,
  updateMenuItems,
  vocabularyMenuItems,
} from "./menu-registry";
import type { MenuItem } from "./menu-registry";
import type { SuggestionView } from "./suggestion-view";

const itemsArb = fc
  .array(fc.integer({ min: 0, max: 5 }), { maxLength: 20 })
  .map((orders): MenuItem[] =>
    orders.map((order, i) => ({ id: `item-${i}`, label: `Item ${i}`, order, action: () => {} })),
  );

describe("buildMenuItems", () => {
  // Feature: compose-screen, Property 19: The action menu list matches the registry, ordered and extensible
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
        for (const item of built.slice(position + 1))
          expect(item.order).toBeGreaterThanOrEqual(order);
      }),
      { numRuns: 300 },
    );
  });
});

describe("suggestion menu items", () => {
  const viewArb = fc
    .tuple(
      fc.constantFrom("water", "want", "thank you", "was"),
      fc.constantFrom<SuggestionView["kind"]>("completion", "expansion", "next-word"),
    )
    .map(([text, kind]) => ({ text, kind }));
  const listArb = fc
    .uniqueArray(viewArb, { selector: (view) => view.text, maxLength: 3 })
    .map((list): SuggestionView[] =>
      list.map((s, i) => ({
        id: `suggestion-${i}`,
        kind: s.kind,
        text: s.text,
        display: s.text,
        label: s.text,
        spokenLabel: s.text,
      })),
    );

  // Feature: suggestions-and-shorthand, Property 21: Suggestion menu items come first, in rank order
  it("come first, in rank order, before the App registry", () => {
    fc.assert(
      fc.property(listArb, fc.nat({ max: 40 }), (list, taps) => {
        const built = buildMenuItems([
          ...coreMenuItems,
          ...vocabularyMenuItems,
          ...suggestionMenuItems(list),
        ]);
        expect(built.map((i) => i.label)).toEqual([
          ...list.map((s) => s.label),
          "Space",
          "Delete",
          "Speak",
          "Clear message",
          "Clear learned words",
          "Close",
        ]);
        expect(built[0]?.label).toBe(list[0]?.label ?? "Space");
        let scan = { listLength: built.length, index: 0 };
        for (let i = 0; i < built.length; i++) scan = scanReduce(scan, { type: "next" }).state;
        expect(scan.index).toBe(0);
        for (let i = 0; i < taps; i++) scan = scanReduce(scan, { type: "next" }).state;
        expect(scan.index).toBe(taps % built.length);
      }),
      { numRuns: 300 },
    );
  });
});

describe("Update item placement", () => {
  const appRegistry = [
    ...coreMenuItems,
    ...vocabularyMenuItems,
    ...phrasesMenuItems,
    ...alarmMenuItems,
  ];
  const viewArb = fc
    .tuple(
      fc.constantFrom("water", "want", "thank you", "was"),
      fc.constantFrom<SuggestionView["kind"]>("completion", "expansion", "next-word"),
    )
    .map(([text, kind]) => ({ text, kind }));
  const listArb = fc
    .uniqueArray(viewArb, { selector: (view) => view.text, maxLength: 3 })
    .map((list): SuggestionView[] =>
      list.map((s, i) => ({
        id: `suggestion-${i}`,
        kind: s.kind,
        text: s.text,
        display: s.text,
        label: s.text,
        spokenLabel: s.text,
      })),
    );
  /** As the controller builds it at menu open: registry, then dynamic items, then suggestions. */
  const build = (list: readonly SuggestionView[], updateWaiting: boolean) =>
    buildMenuItems([
      ...appRegistry,
      ...(updateWaiting ? updateMenuItems(() => {}) : []),
      ...suggestionMenuItems(list),
    ]).map((item) => item.label);

  // Feature: offline-and-deploy, Property 5: The Update item sits after Alarm and before Close, and only while an update waits
  it("Property 5: sits after Alarm and before Close, and only while an update waits", () => {
    fc.assert(
      fc.property(listArb, fc.boolean(), (list, updateWaiting) => {
        const labels = build(list, updateWaiting);
        const at = labels.indexOf("Update ready");
        expect(at >= 0).toBe(updateWaiting);
        expect(labels.filter((label) => label === "Update ready").length).toBe(
          updateWaiting ? 1 : 0,
        );
        if (updateWaiting) {
          expect(labels[at - 1]).toBe("Alarm");
          expect(labels[at + 1]).toBe("Close");
        }
        expect(labels.filter((label) => label !== "Update ready")).toEqual(build(list, false));
      }),
      { numRuns: 300 },
    );
  });
});
