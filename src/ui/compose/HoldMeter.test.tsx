import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { defaultTimingConfig, effectiveTiming } from "../../engine";
import { HoldMeter } from "./HoldMeter";
import { LetterPauseRing } from "./LetterPauseRing";
import { remainingPause } from "./pause-ring";

afterEach(cleanup);

const timing = effectiveTiming(defaultTimingConfig("keyboard"), null);

describe("HoldMeter", () => {
  it("has three labelled zones", () => {
    const { container } = render(<HoldMeter timing={timing} pressStartedAt={null} now={0} reducedMotion={false} />);
    expect([...container.querySelectorAll(".hold-meter__zone")].map((z) => z.textContent)).toEqual(["Dot", "Dash", "Menu"]);
    expect(screen.getByTestId("hold-zone").textContent).toBe("Ready");
  });

  it("names the current zone as text", () => {
    const { rerender } = render(<HoldMeter timing={timing} pressStartedAt={0} now={100} reducedMotion={false} />);
    expect(screen.getByTestId("hold-zone").textContent).toBe("Dot");
    rerender(<HoldMeter timing={timing} pressStartedAt={0} now={timing.dotDashThresholdMs + 10} reducedMotion={false} />);
    expect(screen.getByTestId("hold-zone").textContent).toBe("Dash");
    rerender(<HoldMeter timing={timing} pressStartedAt={0} now={timing.longHoldThresholdMs + 10} reducedMotion={false} />);
    expect(screen.getByTestId("hold-zone").textContent).toBe("Menu");
  });

  it("moves the zone boundaries when the timing changes", () => {
    const slower = { ...timing, dotDashThresholdMs: timing.dotDashThresholdMs * 1.5, longHoldThresholdMs: timing.longHoldThresholdMs * 1.5 };
    const { container, rerender } = render(<HoldMeter timing={timing} pressStartedAt={null} now={0} reducedMotion={false} />);
    const dashLeft = () => container.querySelector('[data-zone-name="dash"]')?.getAttribute("style") ?? "";
    const before = dashLeft();
    rerender(<HoldMeter timing={{ ...slower, longHoldThresholdMs: timing.longHoldThresholdMs }} pressStartedAt={null} now={0} reducedMotion={false} />);
    expect(dashLeft()).not.toBe(before);
  });

  it("fills in whole zones under reduced motion", () => {
    const { container } = render(<HoldMeter timing={timing} pressStartedAt={0} now={50} reducedMotion />);
    const fill = container.querySelector(".hold-meter__fill")?.getAttribute("style") ?? "";
    const dash = container.querySelector('[data-zone-name="dash"]')?.getAttribute("style") ?? "";
    const dashLeft = /left: ([\d.]+%)/.exec(dash)?.[1];
    expect(fill).toContain(`width: ${dashLeft}`);
  });
});

describe("LetterPauseRing", () => {
  it("is labelled for screen readers at the end of the meter row", () => {
    const { container } = render(
      <LetterPauseRing sequence={["dot"]} startedAt={0} letterPauseMs={1000} now={100} reducedMotion={false} />,
    );
    expect(container.textContent).toContain("time left before the letter is committed");
    expect(container.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  });
});

describe("HoldMeter design", () => {
  it("draws two fine tick marks between the three zones", () => {
    render(<HoldMeter timing={timing} pressStartedAt={null} now={0} reducedMotion={false} />);
    expect(screen.getAllByTestId("meter-tick")).toHaveLength(2);
  });

  it("moves the zone widths and ticks together when the timing changes", () => {
    const { rerender } = render(<HoldMeter timing={timing} pressStartedAt={null} now={0} reducedMotion={false} />);
    const ticks = () => screen.getAllByTestId("meter-tick").map((t) => t.getAttribute("style"));
    const before = ticks();
    rerender(
      <HoldMeter timing={{ ...timing, dotDashThresholdMs: timing.dotDashThresholdMs * 1.4 }} pressStartedAt={null} now={0} reducedMotion={false} />,
    );
    expect(ticks()).not.toEqual(before);
  });

  it("keeps the full zone name for screen readers when a zone is too narrow to show it", () => {
    const narrow = { ...timing, dotDashThresholdMs: 20 };
    const { container } = render(<HoldMeter timing={narrow} pressStartedAt={null} now={0} reducedMotion={false} />);
    const dot = container.querySelector('[data-zone-name="dot"]');
    expect(dot?.querySelector('[aria-hidden="true"]')?.textContent).toBe("D");
    expect(dot?.querySelector(".sr-only")?.textContent).toBe("Dot");
  });

  it("is one 14 px track with the zone names in small caps underneath", () => {
    const css = readFileSync(join(process.cwd(), "src/ui/compose/compose.css"), "utf8");
    expect(/\.hold-meter__track \{([^}]*)\}/.exec(css)?.[1]).toContain("height: 14px");
    expect(/\.hold-meter__zone \{([^}]*)\}/.exec(css)?.[1]).toContain("all-small-caps");
  });

  it("reads out the zone for screen readers", () => {
    render(<HoldMeter timing={timing} pressStartedAt={0} now={timing.dotDashThresholdMs + 10} reducedMotion={false} />);
    expect(screen.getByRole("meter").getAttribute("aria-valuetext")).toBe("Dash zone");
  });
});

describe("LetterPauseRing (original)", () => {
  it("is hidden when no letter is waiting and shows the draining ring when one is", () => {
    const { container, rerender } = render(
      <LetterPauseRing sequence={[]} startedAt={null} letterPauseMs={960} now={0} reducedMotion={false} />,
    );
    expect(container.querySelector(".pause-ring__arc")).toBeNull();
    rerender(<LetterPauseRing sequence={["dot", "dash"]} startedAt={0} letterPauseMs={1000} now={250} reducedMotion={false} />);
    expect(Number(container.querySelector(".pause-ring__arc")?.getAttribute("data-remaining"))).toBeCloseTo(0.75);
    expect(container.textContent).toContain("Letter pause");
  });

  it("drains in quarters under reduced motion", () => {
    expect(remainingPause(0, 1000, 100, true)).toBe(1);
    expect(remainingPause(0, 1000, 300, true)).toBe(0.75);
    expect(remainingPause(0, 1000, 5000, true)).toBe(0);
    expect(remainingPause(0, 1000, 300, false)).toBeCloseTo(0.7);
  });
});
