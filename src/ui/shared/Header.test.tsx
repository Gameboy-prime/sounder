import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { defaultTimingConfig, effectiveTiming } from "../../engine";
import { Header } from "./Header";
import { wordsPerMinute } from "./speed";

afterEach(cleanup);

const timing = effectiveTiming(defaultTimingConfig("keyboard"), null);

describe("Header", () => {
  it("shows the wordmark, the source and the speed in words per minute", () => {
    render(<Header activeSource="keyboard" timing={timing} />);
    expect(screen.getByTestId("chip-source").textContent).toBe("Input: Space bar");
    expect(screen.getByTestId("chip-speed").textContent).toBe(
      `Speed: ${wordsPerMinute(timing.unitMs)}\u00a0wpm words per minute`,
    );
    expect(screen.getByText("Sounder")).toBeTruthy();
  });

  it("derives the speed from the unit: 240 ms is 5 words per minute", () => {
    expect(wordsPerMinute(240)).toBe(5);
    expect(wordsPerMinute(120)).toBe(10);
    expect(wordsPerMinute(0)).toBe(0);
  });

  it("never shows an empty source chip", () => {
    render(<Header activeSource={null} timing={timing} />);
    expect(screen.getByTestId("chip-source").textContent).toBe("Input: Any switch");
  });

  it("updates the source and the speed together", () => {
    const { rerender } = render(<Header activeSource="keyboard" timing={timing} />);
    rerender(<Header activeSource="pointer" timing={{ ...timing, unitMs: 120 }} />);
    expect(screen.getByTestId("chip-source").textContent).toBe("Input: Touch or mouse");
    expect(screen.getByTestId("chip-speed").textContent).toContain("10");
  });

  it("is information only: no buttons, links or inputs", () => {
    const { container } = render(<Header activeSource="gamepad" timing={timing} />);
    expect(
      container.querySelectorAll("button, a, input, select, [role=button], [tabindex]"),
    ).toHaveLength(0);
  });

  it("keeps a Compose heading for assistive technology", () => {
    render(<Header activeSource={null} timing={timing} />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Compose");
  });

  it("names another screen in the heading when given a title", () => {
    render(<Header activeSource={null} timing={timing} title="Phrases" />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Phrases");
  });
});
