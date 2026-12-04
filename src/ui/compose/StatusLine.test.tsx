import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { StatusLine } from "./StatusLine";

afterEach(cleanup);

const said = { id: 1, text: "Letter E" };

describe("StatusLine", () => {
  it("says what happened in a polite live region", () => {
    render(<StatusLine announcement={said} />);
    const status = screen.getByTestId("status");
    expect(status.textContent).toBe("Letter E");
    expect(status.getAttribute("role")).toBe("status");
    expect(status.getAttribute("aria-live")).toBe("polite");
  });

  it("says Ready when there is nothing to say", () => {
    render(<StatusLine announcement={{ id: 0, text: "" }} />);
    expect(screen.getByTestId("status").textContent).toBe("Ready");
  });

  it.each([
    ["dot", "Dot"],
    ["dash", "Dash"],
    ["menu", "Menu"],
  ] as const)("names the %s zone while the switch is down", (zone, name) => {
    render(<StatusLine announcement={said} holdZone={zone} />);
    expect(screen.getByTestId("status-zone").textContent).toBe(name);
  });

  it("keeps the announcement in the live region while the zone is shown", () => {
    render(<StatusLine announcement={said} holdZone="dash" />);
    const status = screen.getByTestId("status");
    expect(status.textContent).toContain("Letter E");
    expect(status.className).toContain("status--zone");
    // The zone name is for the eye; the meter announces it for screen readers.
    expect(screen.getByTestId("status-zone").getAttribute("aria-hidden")).toBe("true");
  });

  it("shows no zone while the switch is up", () => {
    render(<StatusLine announcement={said} holdZone={null} />);
    expect(screen.queryByTestId("status-zone")).toBeNull();
  });

  it("shows a persistent notice in place of the last announcement", () => {
    render(
      <StatusLine
        announcement={{ id: 4, text: "Learned words cleared. Menu closed." }}
        notice="Learned words cleared"
      />,
    );
    expect(screen.getByTestId("status").textContent).toBe("Learned words cleared");
  });

  it("shows a first-session hint under the press text, once, without hiding the press text", () => {
    render(<StatusLine announcement={said} hint="Suggestions are first in the menu" />);
    expect(screen.getByTestId("status").textContent).toBe("Letter E");
    const hint = screen.getByTestId("status-hint");
    expect(hint.textContent).toBe("Suggestions are first in the menu");
    // The live region reads the hint once, joined to the announcement; the line is not read again.
    expect(hint.getAttribute("aria-hidden")).toBe("true");
    expect(hint.closest("[role='status']")).toBeNull();
  });

  it("shows no hint line when there is no hint", () => {
    render(<StatusLine announcement={said} />);
    expect(screen.queryByTestId("status-hint")).toBeNull();
  });

  it("is one calm line in the body font, not monospace", () => {
    const css = readFileSync(join(process.cwd(), "src/ui/compose/compose.css"), "utf8");
    const rule = /\n\.status \{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(rule).toContain("var(--font-sans)");
    expect(rule).not.toContain("mono");
    expect(rule).toContain("white-space: nowrap");
    expect(rule).toContain("var(--color-muted)");
  });
});
