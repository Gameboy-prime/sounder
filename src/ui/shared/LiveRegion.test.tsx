import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { LiveRegion } from "./LiveRegion";

afterEach(cleanup);

describe("LiveRegion", () => {
  it("is a polite live region that stays in the page", () => {
    const { rerender } = render(<LiveRegion announcement={null} />);
    const region = screen.getByTestId("live-region");
    expect(region.getAttribute("aria-live")).toBe("polite");
    expect(region.textContent).toBe("");
    rerender(<LiveRegion announcement={{ id: 1, text: "Added. Hi" }} />);
    expect(screen.getByTestId("live-region")).toBe(region);
    expect(region.textContent).toBe("Added. Hi");
  });

  it("announces a repeated text again: a new id gives a new node", () => {
    const { rerender } = render(<LiveRegion announcement={{ id: 1, text: "Already first." }} />);
    const region = screen.getByTestId("live-region");
    const first = region.firstElementChild;
    rerender(<LiveRegion announcement={{ id: 2, text: "Already first." }} />);
    const second = region.firstElementChild;
    expect(second?.textContent).toBe("Already first.");
    expect(second).not.toBe(first);
    expect(first?.isConnected).toBe(false);
  });

  it("keeps the same node when the announcement is unchanged", () => {
    const { rerender } = render(<LiveRegion announcement={{ id: 3, text: "Deleted. Hi" }} />);
    const node = screen.getByTestId("live-region").firstElementChild;
    rerender(<LiveRegion announcement={{ id: 3, text: "Deleted. Hi" }} />);
    expect(screen.getByTestId("live-region").firstElementChild).toBe(node);
  });
});
