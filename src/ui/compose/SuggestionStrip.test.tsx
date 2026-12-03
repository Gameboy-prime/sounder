import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { SuggestionStrip } from "./SuggestionStrip";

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
    expect(screen.getAllByTestId("suggestion-pill").map((n) => n.textContent)).toEqual(["please", "thank", "you"]);
  });

  it("adds no scan target or pointer-only control", () => {
    const { container } = render(<SuggestionStrip suggestions={["yes", "no"]} />);
    expect(container.querySelectorAll("button, a, input, [role=button], [tabindex]")).toHaveLength(0);
  });
});
