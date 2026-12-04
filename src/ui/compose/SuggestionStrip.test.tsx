import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { SuggestionStrip } from "./SuggestionStrip";
import type { SuggestionView } from "./suggestion-view";

afterEach(cleanup);

describe("SuggestionStrip", () => {
  it("draws nothing while empty, but keeps its row reserved in the stylesheet", () => {
    render(<SuggestionStrip />);
    expect(screen.getByTestId("suggestions").children).toHaveLength(0);
    const css = readFileSync(join(process.cwd(), "src/ui/compose/compose.css"), "utf8");
    expect(/\n\.suggestions \{([^}]*)\}/.exec(css)?.[1]).toContain("min-height: 40px");
  });

  it("lays out up to three pills", () => {
    render(<SuggestionStrip suggestions={["please", "thank", "you", "extra"]} />);
    expect(screen.getAllByTestId("suggestion-pill").map((n) => n.textContent)).toEqual([
      "please",
      "thank",
      "you",
    ]);
  });

  it("adds no scan target or pointer-only control", () => {
    const { container } = render(<SuggestionStrip suggestions={["yes", "no"]} />);
    expect(container.querySelectorAll("button, a, input, [role=button], [tabindex]")).toHaveLength(
      0,
    );
  });

  const water: SuggestionView = {
    id: "suggestion-0",
    kind: "expansion",
    text: "water",
    trigger: "wtr",
    display: "Water",
    label: "wtr \u2192 Water",
    spokenLabel: "wtr, shorthand for Water",
  };
  const want: SuggestionView = {
    id: "suggestion-1",
    kind: "completion",
    text: "want",
    display: "Want",
    label: "Want",
    spokenLabel: "Want",
  };
  const was: SuggestionView = {
    id: "suggestion-2",
    kind: "completion",
    text: "was",
    display: "Was",
    label: "Was",
    spokenLabel: "Was",
  };

  it("marks a shorthand expansion with both forms and the word shorthand", () => {
    render(<SuggestionStrip suggestions={[water, want]} />);
    const [first, second] = screen.getAllByTestId("suggestion-pill");
    expect(first?.textContent).toBe("wtr\u2192Water, shorthand");
    expect(first?.querySelector("[aria-hidden='true']")?.textContent).toBe("\u2192");
    expect(first?.querySelector(".sr-only")?.textContent).toBe(", shorthand");
    expect(second?.textContent).toBe("Want");
  });

  it("hides the pills that do not fit, from the end, keeping rank order", () => {
    const widths: Record<string, number> = { suggestions: 300 };
    const spy = vi
      .spyOn(HTMLElement.prototype, "getBoundingClientRect")
      .mockImplementation(function (this: HTMLElement) {
        const width =
          this.dataset.testid === "suggestions"
            ? (widths.suggestions ?? 0)
            : this.textContent?.startsWith("wtr")
              ? 160
              : 120;
        return {
          width,
          height: 40,
          top: 0,
          left: 0,
          right: width,
          bottom: 40,
          x: 0,
          y: 0,
          toJSON: () => ({}),
        } as DOMRect;
      });
    render(<SuggestionStrip suggestions={[water, want, was]} />);
    const pills = screen.getAllByTestId("suggestion-pill");
    // 160 + gap + 120 fits in 300 only without a third pill.
    expect(pills.map((p) => p.hidden)).toEqual([false, false, true]);
    spy.mockRestore();
  });

  it("keeps a fixed one-row height and large pills in the stylesheet, with no ellipsis", () => {
    const css = readFileSync(join(process.cwd(), "src/ui/compose/compose.css"), "utf8");
    const row = /\n\.suggestions \{([^}]*)\}/.exec(css)?.[1] ?? "";
    const pill = /\n\.suggestions__pill \{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(row).toContain("height: 40px");
    expect(row).toContain("overflow: hidden");
    // Changed in final-polish: the size is the --text-lg token (1.5rem), still over 22 px.
    expect(pill).toContain("font-size: var(--text-lg)");
    expect(pill).not.toContain("ellipsis");
    expect(pill).not.toContain("--signal");
  });
});
