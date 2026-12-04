import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ScanList } from "./ScanList";
import type { ScanItemView } from "./ScanList";

const ITEMS: readonly ScanItemView[] = [
  { id: "p0", label: "Yes", kind: "phrase" },
  { id: "p1", label: "Thank you", kind: "phrase" },
  {
    id: "add",
    label: "Add current message",
    kind: "action",
    unavailable: "Nothing to add. Write a message in Compose first.",
  },
  { id: "back", label: "Back", kind: "back" },
];

const scrollIntoView = vi.fn();

beforeEach(() => {
  scrollIntoView.mockClear();
  // jsdom has no layout, so scrollIntoView does not exist there.
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
    configurable: true,
    writable: true,
    value: scrollIntoView,
  });
});
afterEach(cleanup);

function renderList(index: number, items = ITEMS, reducedMotion = false) {
  return render(
    <>
      <h2 id="list-title">Phrases</h2>
      <ScanList titleId="list-title" items={items} index={index} reducedMotion={reducedMotion} />
    </>,
  );
}

const highlightedItems = () =>
  screen.getAllByTestId("scan-item").filter((el) => el.getAttribute("data-highlighted") === "true");

describe("ScanList", () => {
  it("is a listbox named by the list title, with one option per item in order", () => {
    renderList(0);
    const list = screen.getByRole("listbox", { name: "Phrases" });
    expect(list).toBeTruthy();
    expect(
      screen.getAllByRole("option").map((o) => o.querySelector(".scan-item__label")?.textContent),
    ).toEqual(["Yes", "Thank you", "Add current message", "Back"]);
  });

  it("highlights exactly one item, with the pointer mark and aria-selected", () => {
    const { rerender } = renderList(1);
    expect(highlightedItems()).toHaveLength(1);
    const item = highlightedItems()[0] as HTMLElement;
    expect(item.textContent).toContain("Thank you");
    expect(item.className).toContain("is-highlighted");
    expect(item.getAttribute("aria-selected")).toBe("true");
    expect(item.querySelector(".scan-item__pointer")?.textContent).toBe("\u25B6");
    expect(
      screen.getAllByRole("option").filter((o) => o.getAttribute("aria-selected") === "true"),
    ).toHaveLength(1);
    for (let i = 0; i < ITEMS.length; i++) {
      rerender(
        <>
          <h2 id="list-title">Phrases</h2>
          <ScanList titleId="list-title" items={ITEMS} index={i} reducedMotion={false} />
        </>,
      );
      expect(highlightedItems()).toHaveLength(1);
      expect(screen.getAllByTestId("scan-item").indexOf(highlightedItems()[0] as HTMLElement)).toBe(
        i,
      );
      expect(screen.getAllByText("\u25B6")).toHaveLength(1);
    }
  });

  it("shows an unavailable item's reason as visible text and keeps it in the scan order", () => {
    renderList(2);
    const reason = screen.getByTestId("scan-item-unavailable");
    expect(reason.textContent).toBe(
      "Unavailable: Nothing to add. Write a message in Compose first.",
    );
    expect(reason.className).not.toContain("sr-only");
    const item = highlightedItems()[0] as HTMLElement;
    expect(item.contains(reason)).toBe(true);
    expect(item.getAttribute("aria-disabled")).toBe("true");
    expect(screen.getAllByTestId("scan-item-unavailable")).toHaveLength(1);
  });

  it("brings the highlighted item into view when the highlight changes", () => {
    const { rerender } = renderList(0);
    scrollIntoView.mockClear();
    rerender(
      <>
        <h2 id="list-title">Phrases</h2>
        <ScanList titleId="list-title" items={ITEMS} index={3} reducedMotion={false} />
      </>,
    );
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(scrollIntoView.mock.contexts[0]).toBe(highlightedItems()[0]);
    expect(scrollIntoView).toHaveBeenCalledWith({ block: "nearest", behavior: "auto" });
  });

  it("does not scroll again when nothing changed", () => {
    const { rerender } = renderList(1);
    scrollIntoView.mockClear();
    rerender(
      <>
        <h2 id="list-title">Phrases</h2>
        <ScanList titleId="list-title" items={ITEMS} index={1} reducedMotion={false} />
      </>,
    );
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it("marks reduced motion on the list so the highlight does not scale", () => {
    renderList(0, ITEMS, true);
    expect(screen.getByTestId("scan-list").className).toContain("scan-list--reduced-motion");
  });

  it("renders no handlers: the items are not focusable or clickable", () => {
    const { container } = renderList(0);
    expect(container.querySelectorAll("button, a, input, [onclick]")).toHaveLength(0);
    // The only tab stop is the list itself, which a keyboard helper needs to reach its scroll
    // region (axe scrollable-region-focusable). No item is focusable.
    const tabStops = container.querySelectorAll("[tabindex]");
    expect(tabStops).toHaveLength(1);
    expect(tabStops[0]).toBe(screen.getByTestId("scan-list"));
    expect(tabStops[0]?.getAttribute("tabindex")).toBe("0");
    expect(container.querySelectorAll('[role="option"][tabindex]')).toHaveLength(0);
  });

  it("points aria-activedescendant at the highlighted item, and at nothing when none is highlighted", () => {
    renderList(1);
    expect(screen.getByTestId("scan-list").getAttribute("aria-activedescendant")).toBe(
      "scan-item-p1",
    );
    cleanup();
    renderList(ITEMS.length);
    expect(screen.getByTestId("scan-list").hasAttribute("aria-activedescendant")).toBe(false);
  });
});

describe("ScanList styles", () => {
  const css = readFileSync(join(process.cwd(), "src/ui/shared/scan-list.css"), "utf8");
  const rule = (selector: string) =>
    new RegExp(`${selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} \\{([^}]*)\\}`).exec(css)?.[1] ??
    "";

  // Changed in first-impressions: the highlight is an inset ring, so it never changes the box.
  // Changed in final-polish: the ring and background are two shared properties, declared once here.
  it("draws the scan highlight as a 4 px brass ring inside the item's own box", () => {
    expect(rule(".scan-item")).toContain("border: 0");
    expect(rule(".scan-item")).toContain("align-items: center");
    expect(rule(":root")).toContain("--highlight-ring: inset 0 0 0 4px var(--color-brass)");
    expect(rule(":root")).toContain("--highlight-background: var(--color-ink-lift)");
    const highlighted = rule(".scan-item.is-highlighted");
    expect(highlighted).toContain("box-shadow: var(--highlight-ring)");
    expect(highlighted).toContain("var(--highlight-background)");
    // Nothing that would change the box or move the item.
    expect(highlighted).not.toMatch(/transform|border|margin|padding|width|height/);
    expect(css).not.toMatch(/scale\(/);
  });

  // Changed in final-polish: the two reading sizes are the tokens --text-reading and
  // --text-reading-wide, whose values are checked in the theme below.
  it("sets phrases at 28 px or more on phones and 40 px from 1024 px, scaled by the text size", () => {
    expect(rule(".scan-item--phrase")).toContain(
      "calc(var(--text-reading) * var(--text-scale, 1))",
    );
    expect(css).toMatch(
      /@media \(min-width: 1024px\) \{\s*\.scan-item--phrase \{[^}]*var\(--text-reading-wide\) \* var\(--text-scale, 1\)/,
    );
    const theme = readFileSync(join(process.cwd(), "src/ui/theme.css"), "utf8");
    expect(theme).toContain("--text-reading: max(28px, 1.75rem)");
    expect(theme).toContain("--text-reading-wide: max(40px, 2.5rem)");
    expect(rule(".scan-item")).toContain("var(--font-sans)");
  });

  it("wraps long text and lets the program scroll the list", () => {
    expect(rule(".scan-item__label")).toContain("overflow-wrap: anywhere");
    expect(rule(".scan-list")).toContain("overflow-y: auto");
    expect(css).not.toMatch(/text-overflow|line-clamp/);
  });
});
