import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";

afterEach(() => {
  cleanup();
});

function key(type: "keydown" | "keyup", code = "Space"): void {
  window.dispatchEvent(new KeyboardEvent(type, { code, key: " ", bubbles: true, cancelable: true }));
}

describe("App", () => {
  it("shows Welcome first, then Compose on the first press, which is not keyed", () => {
    render(<App />);
    expect(screen.getByRole("heading", { name: "Sounder" })).toBeTruthy();
    expect(screen.queryByTestId("compose")).toBeNull();

    act(() => key("keydown"));
    expect(screen.getByTestId("compose")).toBeTruthy();
    act(() => key("keyup"));

    // The press that woke the app left no mark on the tape and no sequence.
    expect(screen.getByTestId("tape").textContent).toContain("The tape shows what you key.");
    expect(screen.getByTestId("message-prompt")).toBeTruthy();
    expect(screen.getByTestId("pause-ring").getAttribute("data-waiting")).toBe("false");
  });

  it("moves on the first pointer press too, and shows only one screen", () => {
    render(<App />);
    const target = screen.getByRole("button", { name: /begin/i });
    const down = new Event("pointerdown", { bubbles: true, cancelable: true });
    Object.assign(down, { pointerId: 7, pointerType: "touch", button: 0 });
    act(() => {
      target.dispatchEvent(down);
    });
    expect(screen.getByTestId("compose")).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Sounder" })).toBeNull();
    const up = new Event("pointerup", { bubbles: true, cancelable: true });
    Object.assign(up, { pointerId: 7, pointerType: "touch", button: 0 });
    act(() => {
      window.dispatchEvent(up);
    });
    expect(screen.getByTestId("tape").textContent).toContain("The tape shows what you key.");
  });

  it("wires suggestions: the word-list status is shown and the menu offers Clear learned words before Close", () => {
    render(<App />);
    act(() => key("keydown"));
    act(() => key("keyup"));
    const compose = screen.getByTestId("compose");
    expect(["idle", "loading", "ready", "failed"]).toContain(compose.getAttribute("data-word-list"));
    // A long hold opens the menu. Step the clock the browser environment reads, keeping it
    // monotonic with the real time already seen.
    const base = performance.now();
    let offset = 0;
    const spy = vi.spyOn(performance, "now").mockImplementation(() => base + offset);
    try {
      act(() => key("keydown"));
      offset = 2500;
      act(() => key("keyup"));
      const labels = screen.getAllByTestId("menu-item").map((item) => item.querySelector(".action-menu__label")?.textContent);
      expect(labels.slice(-2)).toEqual(["Clear learned words", "Close"]);
    } finally {
      spy.mockRestore();
    }
  });
});
