import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { LetterPauseRing } from "./LetterPauseRing";
import { remainingPause } from "./pause-ring";

// Split out of HoldMeter.test.tsx when the HoldMeter moved to src/ui/shared (phrases-and-alarm 8.1).
// The ring stays in Compose, so its tests stay here, unchanged.

afterEach(cleanup);

describe("LetterPauseRing", () => {
  it("is labelled for screen readers at the end of the meter row", () => {
    const { container } = render(
      <LetterPauseRing
        sequence={["dot"]}
        startedAt={0}
        letterPauseMs={1000}
        now={100}
        reducedMotion={false}
      />,
    );
    expect(container.textContent).toContain("time left before the letter is committed");
    expect(container.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  });
});

describe("LetterPauseRing (original)", () => {
  it("is hidden when no letter is waiting and shows the draining ring when one is", () => {
    const { container, rerender } = render(
      <LetterPauseRing
        sequence={[]}
        startedAt={null}
        letterPauseMs={960}
        now={0}
        reducedMotion={false}
      />,
    );
    expect(container.querySelector(".pause-ring__arc")).toBeNull();
    rerender(
      <LetterPauseRing
        sequence={["dot", "dash"]}
        startedAt={0}
        letterPauseMs={1000}
        now={250}
        reducedMotion={false}
      />,
    );
    expect(
      Number(container.querySelector(".pause-ring__arc")?.getAttribute("data-remaining")),
    ).toBeCloseTo(0.75);
    expect(container.textContent).toContain("Letter pause");
  });

  it("drains in quarters under reduced motion", () => {
    expect(remainingPause(0, 1000, 100, true)).toBe(1);
    expect(remainingPause(0, 1000, 300, true)).toBe(0.75);
    expect(remainingPause(0, 1000, 5000, true)).toBe(0);
    expect(remainingPause(0, 1000, 300, false)).toBeCloseTo(0.7);
  });
});
