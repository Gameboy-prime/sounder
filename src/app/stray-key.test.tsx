import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";
import type { Screen } from "./App";
import { createServices } from "./services";

afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
});

const SPACE_BAR_NOTICE = "Sounder listens to the space bar only. Press it, or click the brass key.";

function keydown(code: string, key: string, init: KeyboardEventInit = {}): KeyboardEvent {
  const event = new KeyboardEvent("keydown", {
    code,
    key,
    bubbles: true,
    cancelable: true,
    ...init,
  });
  act(() => {
    window.dispatchEvent(event);
  });
  return event;
}

/** A tap that lasts 150 ms on a clock the test moves by hand, as the other App tests do. */
function tapSpace(): void {
  const base = performance.now();
  const spy = vi.spyOn(performance, "now").mockReturnValue(base);
  keydown("Space", " ");
  spy.mockReturnValue(base + 150);
  act(() => {
    window.dispatchEvent(
      new KeyboardEvent("keyup", { code: "Space", key: " ", bubbles: true, cancelable: true }),
    );
  });
  spy.mockRestore();
}

function mount(initialScreen: Screen) {
  const services = createServices();
  render(<App services={services} initialScreen={initialScreen} />);
  return services;
}

describe("a key Sounder does not listen to, on Welcome", () => {
  it("says which key it listens to in the prompt, for Enter and for a letter", () => {
    mount("welcome");
    keydown("Enter", "Enter");
    expect(screen.getByTestId("welcome-prompt").textContent).toBe(SPACE_BAR_NOTICE);
    expect(screen.getByTestId("stray-key-live-region").textContent).toBe(SPACE_BAR_NOTICE);
    cleanup();
    mount("welcome");
    keydown("KeyA", "a");
    expect(screen.getByTestId("welcome-prompt").textContent).toBe(SPACE_BAR_NOTICE);
  });

  it("does not wake the app, and the space bar clears the line and wakes it", () => {
    mount("welcome");
    keydown("Enter", "Enter");
    expect(screen.getByRole("heading", { name: "Sounder" })).toBeTruthy();
    expect(screen.queryByTestId("tour")).toBeNull();
    keydown("Space", " ");
    expect(screen.getByTestId("welcome-prompt").textContent).toBe(
      "Press the space bar, or click the brass key",
    );
    expect(screen.getByTestId("stray-key-live-region").textContent).toBe("");
    act(() => {
      window.dispatchEvent(new KeyboardEvent("keyup", { code: "Space", key: " " }));
    });
    expect(screen.getByTestId("tour")).toBeTruthy();
  });
});

describe("a key Sounder does not listen to, on Compose", () => {
  it("says it once in the status line for a letter, Enter and Backspace", () => {
    mount("compose");
    keydown("KeyA", "a");
    const status = () => screen.getByTestId("status").textContent;
    expect(status()).toBe(SPACE_BAR_NOTICE);
    keydown("Enter", "Enter");
    keydown("Backspace", "Backspace");
    expect(status()).toBe(SPACE_BAR_NOTICE);
  });

  it("keys nothing: no dot, no letter, no sequence, no menu", () => {
    mount("compose");
    for (const [code, key] of [
      ["KeyA", "a"],
      ["Enter", "Enter"],
      ["Backspace", "Backspace"],
      ["Digit1", "1"],
    ] as const) {
      keydown(code, key);
    }
    expect(screen.getByTestId("message-prompt")).toBeTruthy();
    expect(screen.getByTestId("tape").querySelectorAll(".tape__group")).toHaveLength(0);
    expect(screen.getByTestId("pause-ring").getAttribute("data-waiting")).toBe("false");
    expect(screen.queryByTestId("action-menu")).toBeNull();
  });

  it("clears at the next real press, and that press keys as usual", () => {
    mount("compose");
    keydown("KeyA", "a");
    expect(screen.getByTestId("status").textContent).toBe(SPACE_BAR_NOTICE);
    tapSpace();
    expect(screen.getByTestId("status").textContent).not.toContain("Sounder listens");
    expect(screen.getByTestId("tape").querySelectorAll(".tape__group").length).toBeGreaterThan(0);
  });

  it("never prevents the key, and stays quiet for keys a helper uses to move focus", () => {
    mount("compose");
    const letter = keydown("KeyA", "a");
    expect(letter.defaultPrevented).toBe(false);
    cleanup();
    mount("compose");
    keydown("Tab", "Tab");
    keydown("Tab", "Tab", { shiftKey: true });
    keydown("ShiftLeft", "Shift", { shiftKey: true });
    keydown("ControlLeft", "Control", { ctrlKey: true });
    keydown("F5", "F5");
    keydown("Escape", "Escape");
    keydown("KeyR", "r", { ctrlKey: true });
    expect(screen.getByTestId("status").textContent).not.toContain("Sounder listens");
  });

  it("still lets the space bar through after a stray key, with no delay", () => {
    mount("compose");
    keydown("Enter", "Enter");
    tapSpace();
    expect(screen.getByTestId("tape").querySelectorAll(".tape__group").length).toBeGreaterThan(0);
  });

  it("names the operator's own key", () => {
    const services = mount("compose");
    act(() => services.settings.setKeyboardKeys({ primary: "KeyG", dot: "KeyF", dash: "KeyJ" }));
    keydown("Space", " ");
    expect(screen.getByTestId("status").textContent).toBe(
      "Sounder listens to the G key only. Press it, or click the brass key.",
    );
  });
});

describe("a key Sounder does not listen to, on the other switch screens", () => {
  const SCREENS: readonly Screen[] = ["phrases", "settings", "about", "learn", "tour"];
  for (const name of SCREENS) {
    it(`shows the line on ${name}, with the same words`, () => {
      mount(name);
      keydown("KeyA", "a");
      expect(screen.getByTestId("stray-key-live-region").textContent).toBe(SPACE_BAR_NOTICE);
      const visible = document.querySelector(
        '[data-testid="screen-status"], [data-testid="phrases-status"]',
      );
      expect(visible?.textContent).toBe(SPACE_BAR_NOTICE);
    });
  }
});
