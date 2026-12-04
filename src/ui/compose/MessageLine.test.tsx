import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { MessageLine } from "./MessageLine";
import { PressControlContext } from "../shared/usePressControl";

afterEach(cleanup);

describe("MessageLine", () => {
  it("shows a brass caret after the text", () => {
    const { container } = render(<MessageLine message="Hi" />);
    const text = screen.getByTestId("message-text");
    expect(text.textContent).toBe("Hi");
    const caret = container.querySelector(".message__caret");
    expect(caret).not.toBeNull();
    expect(caret?.getAttribute("aria-hidden")).toBe("true");
    expect(text.lastElementChild).toBe(caret);
  });

  it("teaches the first letter, with the caret, when empty", () => {
    const { container } = render(<MessageLine message="" />);
    expect(screen.getByTestId("message-prompt").textContent).toBe("Press the space bar once for E");
    expect(container.querySelector(".message__caret")).not.toBeNull();
  });

  it("says the same on a touch device, in its own words", () => {
    render(
      <PressControlContext.Provider value={() => ({ kind: "touch" })}>
        <MessageLine message="" />
      </PressControlContext.Provider>,
    );
    expect(screen.getByTestId("message-prompt").textContent).toBe("Touch the key once for E");
  });

  it("is a labelled region in a box that clips what does not fit", () => {
    render(<MessageLine message="x" />);
    expect(screen.getByRole("region", { name: "Message" }).getAttribute("data-testid")).toBe(
      "message",
    );
  });

  it("scrolls the box to the newest text when the message grows", () => {
    const { rerender } = render(<MessageLine message="a" />);
    const box = screen.getByTestId("message");
    Object.defineProperty(box, "scrollHeight", { value: 400, configurable: true });
    rerender(<MessageLine message={"a ".repeat(200)} />);
    expect(box.scrollTop).toBe(400);
  });
});
