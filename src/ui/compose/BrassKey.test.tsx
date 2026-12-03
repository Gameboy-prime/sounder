import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { BrassKey } from "./BrassKey";

afterEach(cleanup);

describe("BrassKey", () => {
  it("is a switch target with a text name", () => {
    render(<BrassKey pressed={false} activeSource={null} />);
    const key = screen.getByRole("button");
    expect(key.getAttribute("data-switch-target")).toBe("true");
    expect(key.textContent).toContain("Key");
    expect(key.textContent).toContain("Tap dot. Hold dash. Long hold menu.");
    expect(screen.getByRole("button", { name: /^Key/ })).toBe(key);
  });
  it("shows depressed and raised states", () => {
    const { rerender } = render(<BrassKey pressed={false} activeSource="keyboard" />);
    const key = screen.getByRole("button");
    expect(key.getAttribute("data-pressed")).toBe("false");
    rerender(<BrassKey pressed activeSource="keyboard" />);
    expect(key.getAttribute("data-pressed")).toBe("true");
    expect(key.className).toContain("brass-key--down");
    expect(key.getAttribute("aria-pressed")).toBe("true");
  });
  it("names the active source", () => {
    const { rerender } = render(<BrassKey pressed={false} activeSource="pointer" />);
    expect(screen.getByTestId("active-source").textContent).toBe("Touch or mouse");
    rerender(<BrassKey pressed={false} activeSource="gamepad" />);
    expect(screen.getByTestId("active-source").textContent).toBe("Gamepad");
    rerender(<BrassKey pressed={false} activeSource={null} />);
    expect(screen.getByTestId("active-source").textContent).toBe("Any switch");
  });
});
