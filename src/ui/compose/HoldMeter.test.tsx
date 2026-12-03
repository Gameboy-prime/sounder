import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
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
