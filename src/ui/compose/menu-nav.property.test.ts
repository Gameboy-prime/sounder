/**
 * Property tests for the Compose menu navigator: the highlight stays on an item, scanning
 * wraps, a long hold always leads out of the menu, and the menu follows the operator's
 * gestures the way a small independent model of the menu says it should.
 */
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { CLOSED_MENU, menuReduce, menuView } from "./menu-nav";
import type { MenuGesture, MenuState } from "./menu-nav";
import type { MenuItem } from "./menu-registry";

const RUNS = { numRuns: 200 };

const leaf = (id: string): MenuItem => ({ id, label: id, order: 1, action: () => undefined });

const itemArb: fc.Arbitrary<MenuItem> = fc.oneof(
  fc.string({ minLength: 1, maxLength: 6 }).map((id) => leaf(`item-${id}`)),
  fc.constant<MenuItem>({
    ...leaf("confirmed"),
    confirm: { confirmLabel: "Do it", cancelLabel: "Cancel" },
  }),
  fc.integer({ min: 1, max: 4 }).map((n): MenuItem => ({
    ...leaf("more"),
    submenu: Array.from({ length: n }, (_, i) => leaf(`child-${i}`)),
  })),
);

const itemsArb = fc.array(itemArb, { minLength: 1, maxLength: 10 });
const stepArb = fc.constantFrom<MenuGesture>(
  { type: "next" },
  { type: "choose" },
  { type: "back" },
);
const stepsArb = fc.array(stepArb, { maxLength: 40 });

function run(items: readonly MenuItem[], steps: readonly MenuGesture[]): MenuState {
  let state = menuReduce(CLOSED_MENU, { type: "open", items }).state;
  for (const step of steps) state = menuReduce(state, step).state;
  return state;
}

describe("menu navigator", () => {
  it("Feature: code-health, Property 1: the highlight is always on a visible item", () => {
    fc.assert(
      fc.property(itemsArb, stepsArb, (items, steps) => {
        const view = menuView(run(items, steps));
        if (!view.open) return;
        expect(view.index).toBeGreaterThanOrEqual(0);
        expect(view.index).toBeLessThan(view.items.length);
      }),
      RUNS,
    );
  });

  it("Feature: code-health, Property 2: as many taps as there are items return to the first", () => {
    fc.assert(
      fc.property(itemsArb, (items) => {
        const taps = Array.from({ length: items.length }, (): MenuGesture => ({ type: "next" }));
        const view = menuView(run(items, taps));
        expect(view.index).toBe(0);
        expect(view.open).toBe(true);
      }),
      RUNS,
    );
  });

  it("Feature: code-health, Property 3: at most two long holds close the menu from anywhere", () => {
    fc.assert(
      fc.property(itemsArb, stepsArb, (items, steps) => {
        let state = run(items, steps);
        state = menuReduce(state, { type: "back" }).state;
        state = menuReduce(state, { type: "back" }).state;
        expect(menuView(state).open).toBe(false);
      }),
      RUNS,
    );
  });

  /**
   * An independent model of the menu as the operator sees it: which list is shown and which
   * entry is highlighted. It knows nothing of the navigator's state shape.
   */
  interface Model {
    open: boolean;
    list: "top" | "confirm" | "submenu";
    index: number;
    returnTo: number;
  }

  function modelLength(items: readonly MenuItem[], model: Model): number {
    if (model.list === "confirm") return 2;
    if (model.list === "submenu") return (items[model.returnTo]?.submenu?.length ?? 0) + 1;
    return items.length;
  }

  function modelStep(items: readonly MenuItem[], model: Model, step: MenuGesture): Model {
    if (!model.open) return model;
    const length = modelLength(items, model);
    const top = (index: number): Model => ({ open: true, list: "top", index, returnTo: index });
    const closed: Model = { open: false, list: "top", index: 0, returnTo: 0 };
    if (step.type === "next") return { ...model, index: (model.index + 1) % length };
    if (step.type === "back") return model.list === "top" ? closed : top(model.returnTo);
    if (model.list === "confirm") return model.index === 0 ? top(model.returnTo) : closed;
    if (model.list === "submenu") return model.index === length - 1 ? top(model.returnTo) : closed;
    const item = items[model.index];
    if (item?.submenu) return { open: true, list: "submenu", index: 0, returnTo: model.index };
    if (item?.confirm) return { open: true, list: "confirm", index: 0, returnTo: model.index };
    return closed;
  }

  it("Feature: code-health, Property 4: the menu follows the operator's gestures as the model does", () => {
    fc.assert(
      fc.property(itemsArb, stepsArb, (items, steps) => {
        let state = menuReduce(CLOSED_MENU, { type: "open", items }).state;
        let model: Model = { open: true, list: "top", index: 0, returnTo: 0 };
        for (const step of steps) {
          state = menuReduce(state, step).state;
          model = modelStep(items, model, step);
          const view = menuView(state);
          expect(view.open).toBe(model.open);
          if (!model.open) continue;
          expect(view.index).toBe(model.index);
          expect(view.confirming).toBe(model.list === "confirm");
          expect(view.submenu).toBe(model.list === "submenu");
        }
      }),
      RUNS,
    );
  });
});
