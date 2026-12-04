import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PaperSlip } from "./PaperSlip";

afterEach(cleanup);

function logBox(height: number): HTMLElement {
  const box = document.createElement("div");
  Object.defineProperty(box, "offsetHeight", { value: height });
  return box;
}

describe("PaperSlip", () => {
  it("shows the spoken text on one slip that the screen reader skips", () => {
    const logRef = { current: logBox(80) };
    render(<PaperSlip text="I need water" logRef={logRef} onDone={() => {}} />);
    const slip = screen.getByTestId("paper-slip");
    expect(slip.textContent).toBe("I need water");
    expect(slip.getAttribute("aria-hidden")).toBe("true");
    expect(slip.className).not.toContain("paper-slip--fade");
  });

  it("ends when its animation ends, with no timer", () => {
    const onDone = vi.fn();
    render(<PaperSlip text="Hello" logRef={{ current: logBox(80) }} onDone={onDone} />);
    expect(onDone).not.toHaveBeenCalled();
    // React listens to the vendor-prefixed name where the DOM reports the prefixed style (jsdom
    // does), so the test sends the end of the animation under both names; one of them is heard.
    const slip = screen.getByTestId("paper-slip");
    fireEvent(slip, new Event("animationend", { bubbles: true }));
    fireEvent(slip, new Event("webkitAnimationEnd", { bubbles: true }));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("fades in place where there is no log to land on", () => {
    render(<PaperSlip text="Hello" logRef={createRef<HTMLElement>()} onDone={() => {}} />);
    expect(screen.getByTestId("paper-slip").className).toContain("paper-slip--fade");
  });

  it("fades in place where the log has no room", () => {
    render(<PaperSlip text="Hello" logRef={{ current: logBox(0) }} onDone={() => {}} />);
    expect(screen.getByTestId("paper-slip").className).toContain("paper-slip--fade");
  });

  it("is replaced, not stacked, when a second message is spoken before the first slip ends", () => {
    const logRef = { current: logBox(80) };
    const { rerender } = render(
      <PaperSlip key={1} text="First" logRef={logRef} onDone={() => {}} />,
    );
    rerender(<PaperSlip key={2} text="Second" logRef={logRef} onDone={() => {}} />);
    expect(screen.getAllByTestId("paper-slip").map((slip) => slip.textContent)).toEqual(["Second"]);
  });
});
