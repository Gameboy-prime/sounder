import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { encode } from "../../engine";
import { WelcomeScreen } from "./WelcomeScreen";

afterEach(cleanup);

describe("WelcomeScreen", () => {
  it("keeps the words, the heading and the accessible name", () => {
    const { container } = render(<WelcomeScreen />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Sounder");
    expect(screen.getByText("Press any key, tap or click to begin")).toBeTruthy();
    expect(container.textContent).toContain("The key fell silent in 1999.");
    expect(container.textContent).toContain("Press anything to wake it.");
    expect(screen.getByRole("main").getAttribute("aria-label")).toBe("Welcome to Sounder");
  });

  it("draws a fine brass rule under the wordmark", () => {
    render(<WelcomeScreen />);
    const rule = screen.getByTestId("welcome-rule");
    expect(rule.getAttribute("aria-hidden")).toBe("true");
    const heading = screen.getByRole("heading", { level: 1 });
    expect(heading.compareDocumentPosition(rule) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("writes SOUNDER in Morse with the dots and bars the engine gives", () => {
    const { container } = render(<WelcomeScreen />);
    const expected = [..."SOUNDER"].flatMap((char) => encode(char)[0] ?? []);
    const drawn = [...container.querySelectorAll("[data-mark]")].map((n) =>
      n.getAttribute("data-mark"),
    );
    expect(drawn).toEqual(expected.map((element) => (element === "dot" ? "dot" : "dash")));
    expect(drawn).toHaveLength(18);
  });

  it("labels the drawing once, not once per mark", () => {
    render(<WelcomeScreen />);
    expect(screen.getByRole("img", { name: "SOUNDER in Morse code" })).toBeTruthy();
    expect(screen.getAllByRole("img")).toHaveLength(1);
  });

  it("hints at the knob, still and decorative", () => {
    render(<WelcomeScreen />);
    expect(screen.getByTestId("welcome-knob").getAttribute("aria-hidden")).toBe("true");
  });

  it("has no animation or transition and one press target", () => {
    const { container } = render(<WelcomeScreen />);
    const css = container.querySelector("style")?.textContent ?? "";
    expect(css).not.toMatch(/animation|transition|@keyframes/);
    expect(screen.getAllByRole("button")).toHaveLength(1);
    expect(container.querySelectorAll("a, input, select, textarea")).toHaveLength(0);
  });
});
