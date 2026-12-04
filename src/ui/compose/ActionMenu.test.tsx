import { act, cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ActionMenu } from "./ActionMenu";
import { createRig } from "./test-helpers";
import type { Rig } from "./test-helpers";
import { buildMenuItems } from "./menu-registry";
import type { MenuItem } from "./menu-registry";
import { alarmMenuItems, coreMenuItems, updateMenuItems } from "./menu-registry";

afterEach(cleanup);

const DOT = 100;
const DASH = 600;
const LONG = 2000;

function labels(container: HTMLElement): string[] {
  return [...container.querySelectorAll('[data-testid="menu-item"] .action-menu__label')].map(
    (n) => n.textContent ?? "",
  );
}
function highlighted(container: HTMLElement): string[] {
  return [
    ...container.querySelectorAll(
      '[data-testid="menu-item"][data-highlighted="true"] .action-menu__label',
    ),
  ].map((n) => n.textContent ?? "");
}

function renderMenu(rig: Rig) {
  const view = render(<ActionMenu menu={rig.controller.getSnapshot().menu} />);
  const refresh = () => view.rerender(<ActionMenu menu={rig.controller.getSnapshot().menu} />);
  return { ...view, refresh };
}

describe("ActionMenu", () => {
  it("renders nothing while closed", () => {
    const rig = createRig();
    const { container } = renderMenu(rig);
    expect(container.querySelector('[data-testid="action-menu"]')).toBeNull();
  });

  it("lists Space, Delete, Speak, Clear message, Close with one highlight, and hints", () => {
    const rig = createRig();
    act(() => rig.press(LONG));
    const { container } = renderMenu(rig);
    expect(labels(container)).toEqual(["Space", "Delete", "Speak", "Clear message", "Close"]);
    expect(highlighted(container)).toEqual(["Space"]);
    const hints = container.querySelectorAll(".action-menu__hint");
    expect(hints).toHaveLength(3);
    expect(hints[0]?.textContent).toContain("dot dot dash dash");
    expect(container.querySelector('[role="listbox"]')).not.toBeNull();
    expect(container.querySelectorAll('[role="option"][aria-selected="true"]')).toHaveLength(1);
  });

  it("moves the highlight with taps and wraps to the first item", () => {
    const rig = createRig();
    act(() => rig.press(LONG));
    const { container, refresh } = renderMenu(rig);
    const seen: string[] = [];
    for (let i = 0; i < 5; i++) {
      act(() => rig.press(DOT));
      refresh();
      seen.push(...highlighted(container));
    }
    expect(seen).toEqual(["Delete", "Speak", "Clear message", "Close", "Space"]);
  });

  it("asks before clearing, with Cancel first; Cancel and a long hold return without clearing", () => {
    const rig = createRig();
    act(() => rig.press(LONG));
    for (let i = 0; i < 3; i++) act(() => rig.press(DOT));
    act(() => rig.press(DASH));
    const { container, refresh } = renderMenu(rig);
    expect(labels(container)).toEqual(["Cancel", "Clear message"]);
    expect(highlighted(container)).toEqual(["Cancel"]);
    act(() => rig.press(LONG));
    refresh();
    expect(labels(container)).toHaveLength(5);
    expect(rig.controller.getSnapshot().menu.open).toBe(true);
  });

  it("shows later registry items without any change to the component", () => {
    const phrases: MenuItem = { id: "phrases", label: "Phrases", order: 35, action: () => {} };
    const rig = createRig({ menuRegistry: [...coreMenuItems, phrases] });
    act(() => rig.press(LONG));
    const { container } = renderMenu(rig);
    expect(labels(container)).toEqual(
      buildMenuItems([...coreMenuItems, phrases]).map((i) => i.label),
    );
    expect(labels(container)[3]).toBe("Phrases");
  });

  it("renders the Update item as a plain text label after Alarm and before Close", () => {
    const registry = [...coreMenuItems, ...alarmMenuItems];
    const rig = createRig({
      menuRegistry: registry,
      dynamicMenuItems: () => updateMenuItems(() => {}),
    });
    act(() => rig.press(LONG));
    const { container } = renderMenu(rig);
    const names = labels(container);
    expect(names.slice(-3)).toEqual(["Alarm", "Update ready", "Close"]);
    const item = [...container.querySelectorAll('[data-testid="menu-item"]')].find((node) =>
      node.textContent?.includes("Update ready"),
    );
    expect(item?.querySelector("svg, img")).toBeNull();
  });

  it("dims the screen behind with a scrim that has no role, no handler and is hidden from assistive technology", () => {
    const rig = createRig();
    act(() => rig.press(LONG));
    const { container } = renderMenu(rig);
    const scrim = container.querySelector('[data-testid="action-menu-scrim"]');
    expect(scrim).not.toBeNull();
    expect(scrim?.getAttribute("aria-hidden")).toBe("true");
    expect(scrim?.getAttribute("role")).toBeNull();
    expect(scrim?.getAttribute("tabindex")).toBeNull();
    expect(scrim?.hasAttribute("onclick")).toBe(false);
  });

  it("styles the scrim as ink at about 70 percent, with the controls above it and the menu above the controls' height", () => {
    const css = readFileSync(join(process.cwd(), "src/ui/compose/compose.css"), "utf8");
    expect(/\.action-menu-scrim \{([^}]*)\}/.exec(css)?.[1]).toContain("var(--color-shade)");
    expect(readFileSync(join(process.cwd(), "src/ui/theme.css"), "utf8")).toMatch(
      /--color-shade: color-mix\(in srgb, var\(--color-ink\) 70%/,
    );
    const shared = readFileSync(join(process.cwd(), "src/ui/shared/desktop-layout.css"), "utf8");
    const z = (source: string, selector: string) =>
      Number(new RegExp(`${selector} \\{[^}]*z-index: (\\d+)`).exec(source)?.[1]);
    // The controls are the shared `.screen__controls`, declared once for every screen.
    expect(z(shared, "\\.screen__controls")).toBeGreaterThan(z(css, "\\.action-menu"));
    expect(z(css, "\\.action-menu")).toBeGreaterThan(z(css, "\\.action-menu-scrim"));
    expect(/\n\.action-menu \{([^}]*)\}/.exec(css)?.[1]).toContain("var(--controls-height");
  });

  // Changed in first-impressions: the highlight is an inset ring, so it never scales or changes
  // the item's box, with or without reduced motion.
  it("draws the highlighted item as an inset ring and never scales it", () => {
    const css = readFileSync(join(process.cwd(), "src/ui/compose/compose.css"), "utf8");
    const highlighted = /\.action-menu__item\.is-highlighted \{([^}]*)\}/.exec(css)?.[1] ?? "";
    // Changed in final-polish: the ring is read from the one declaration in scan-list.css.
    expect(highlighted).toContain("box-shadow: var(--highlight-ring)");
    expect(highlighted).not.toMatch(/transform|border|margin|padding/);
    const item = /\n\.action-menu__item \{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(item).toContain("border: 0");
  });

  it("has text help for the three gestures", () => {
    const rig = createRig();
    act(() => rig.press(LONG));
    const { container } = renderMenu(rig);
    expect(container.querySelector(".action-menu__help")?.textContent).toContain(
      "Long hold: close",
    );
  });
});

describe("ActionMenu with suggestions", () => {
  const S_DOT = 240;
  const S_DASH = 720;
  const PAUSE = 1010;
  const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

  async function readyRig(): Promise<Rig> {
    const rig = createRig({ suggestions: true });
    await flush();
    for (let i = 0; i < 10; i++) rig.scheduler.runFrame();
    return rig;
  }
  function letter(rig: Rig, pattern: string) {
    for (const ch of pattern) {
      rig.press(ch === "." ? S_DOT : S_DASH);
      rig.settle(240);
    }
    rig.settle(PAUSE);
  }

  it("lists suggestion items first and highlights the first one on open", async () => {
    const rig = await readyRig();
    act(() => letter(rig, ".--")); // W
    act(() => rig.press(LONG));
    const { container } = renderMenu(rig);
    expect(labels(container)).toEqual([
      "Water",
      "Want",
      "Was",
      "Space",
      "Delete",
      "Speak",
      "Clear message",
      "Clear learned words",
      "Close",
    ]);
    expect(highlighted(container)).toEqual(["Water"]);
    expect(container.querySelector(".action-menu")?.classList.contains("action-menu--dense")).toBe(
      true,
    );
  });

  it("highlights Space on open when there are no suggestions, with no dense layout", async () => {
    const rig = await readyRig();
    act(() => rig.press(LONG));
    const { container } = renderMenu(rig);
    expect(labels(container)[0]).toBe("Space");
    expect(highlighted(container)).toEqual(["Space"]);
    expect(container.querySelector(".action-menu")?.classList.contains("action-menu--dense")).toBe(
      false,
    );
  });

  it("names a shorthand item as shorthand for assistive technology", async () => {
    const rig = await readyRig();
    act(() => {
      letter(rig, ".--");
      letter(rig, "-");
      letter(rig, ".-.");
    });
    act(() => rig.press(LONG));
    const { container } = renderMenu(rig);
    const first = container.querySelector('[data-testid="menu-item"]');
    expect(first?.querySelector(".action-menu__label")?.textContent).toBe("wtr \u2192 Water");
    expect(first?.getAttribute("aria-label")).toBe("wtr, shorthand for Water");
    // Items without a spoken label keep their visible label as their name.
    expect(
      container.querySelectorAll('[data-testid="menu-item"]')[1]?.hasAttribute("aria-label"),
    ).toBe(false);
  });

  it("asks before clearing learned words, with Cancel highlighted first", async () => {
    const rig = await readyRig();
    act(() => rig.press(LONG));
    for (let i = 0; i < 4; i++) act(() => rig.press(DOT));
    expect(
      rig.controller.getSnapshot().menu.items[rig.controller.getSnapshot().menu.index]?.label,
    ).toBe("Clear learned words");
    act(() => rig.press(DASH));
    const { container } = renderMenu(rig);
    expect(labels(container)).toEqual(["Cancel", "Clear learned words"]);
    expect(highlighted(container)).toEqual(["Cancel"]);
    expect(container.querySelector(".action-menu__title")?.textContent).toBe(
      "Clear learned words?",
    );
  });
});
