import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ReadyNote } from "./ReadyNote";

afterEach(cleanup);

describe("ReadyNote", () => {
  it("shows Ready offline when visible", () => {
    render(<ReadyNote visible />);
    expect(screen.getByTestId("ready-note").textContent).toBe("Ready offline");
  });

  it("renders nothing when hidden", () => {
    const { container } = render(<ReadyNote visible={false} />);
    expect(container.innerHTML).toBe("");
  });

  it("has no role, no live attribute and is not focusable", () => {
    render(<ReadyNote visible />);
    const note = screen.getByTestId("ready-note");
    expect(note.tagName).toBe("P");
    expect(note.getAttribute("role")).toBeNull();
    expect(note.getAttribute("aria-live")).toBeNull();
    expect(note.getAttribute("tabindex")).toBeNull();
    note.focus();
    expect(document.activeElement).not.toBe(note);
  });
});
