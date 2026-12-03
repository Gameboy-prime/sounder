import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";
import type { Screen } from "./App";
import { createServices } from "./services";

afterEach(() => {
  cleanup();
  localStorage.clear();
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

  it("wires suggestions, Phrases and Alarm: the word-list status is shown and the menu lists every item in order", () => {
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
      // phrases-and-alarm Requirement 1.3: with no suggestions shown, the whole list in order.
      // (Was: the last two were Clear learned words, Close.)
      expect(labels).toEqual(["Space", "Delete", "Speak", "Phrases", "Clear message", "Clear learned words", "Alarm", "Close"]);
    } finally {
      spy.mockRestore();
    }
  });
});

/** Something only that screen shows, so "the same screen shows again" is checked by content. */
function expectScreen(name: Screen): void {
  const container = screen.getByTestId("app-screen");
  expect(container.getAttribute("data-screen")).toBe(name);
  switch (name) {
    case "welcome":
      expect(screen.getByRole("heading", { name: "Sounder" })).toBeTruthy();
      break;
    case "compose":
      expect(screen.getByTestId("compose")).toBeTruthy();
      break;
    case "phrases":
      expect(screen.getByTestId("phrases")).toBeTruthy();
      break;
    case "learn":
    case "settings":
    case "about":
      expect(screen.getByTestId("screen-placeholder")).toBeTruthy();
      expect(screen.getByRole("heading", { name: name[0]?.toUpperCase() + name.slice(1) })).toBeTruthy();
      break;
  }
}

/**
 * Steps the clock the browser environment reads (`performance.now`), keeping it monotonic
 * with the real time already seen.
 */
function virtualTime() {
  const base = performance.now();
  let offset = 0;
  const spy = vi.spyOn(performance, "now").mockImplementation(() => base + offset);
  const press = (ms: number) => {
    act(() => key("keydown"));
    offset += ms;
    act(() => key("keyup"));
    offset += 200;
  };
  return {
    tap: () => press(150),
    hold: () => press(800),
    longHold: () => press(2500),
    restore: () => spy.mockRestore(),
  };
}

describe("App shell: alarm and navigation", () => {
  const SCREENS: readonly Screen[] = ["welcome", "compose", "learn", "phrases", "settings", "about"];

  for (const name of SCREENS) {
    it(`on ${name}, raising the Alarm shows the overlay above the inert screen, and stopping shows ${name} again`, () => {
      const services = createServices();
      render(<App services={services} initialScreen={name} />);
      expectScreen(name);
      expect(screen.getByTestId("app-screen").hasAttribute("inert")).toBe(false);
      expect(screen.queryByRole("alertdialog")).toBeNull();

      act(() => services.alarm.raise());
      const overlay = screen.getByRole("alertdialog", { name: "Help needed" });
      const container = screen.getByTestId("app-screen");
      expect(container.hasAttribute("inert")).toBe(true);
      // The overlay is not inside the inert container, and the screen is still mounted under it.
      expect(container.contains(overlay)).toBe(false);
      expectScreen(name);

      act(() => services.alarm.stopFromButton());
      expect(screen.queryByRole("alertdialog")).toBeNull();
      expect(screen.getByTestId("app-screen").hasAttribute("inert")).toBe(false);
      expectScreen(name);
      expect(screen.getAllByTestId("live-region").some((r) => r.textContent === "Alarm stopped")).toBe(true);
    });
  }

  for (const name of ["learn", "settings", "about"] as const) {
    it(`the ${name} placeholder states its switch path and a press goes to Compose`, () => {
      const services = createServices();
      render(<App services={services} initialScreen={name} />);
      expect(screen.getByText("Press the switch to go to Compose.")).toBeTruthy();
      act(() => key("keydown"));
      expectScreen("compose");
      act(() => key("keyup"));
      expect(screen.getByTestId("tape").textContent).toContain("The tape shows what you key.");
    });
  }

  it("while the Alarm is active, a press reaches no screen: Welcome stays until the Alarm stops", () => {
    const services = createServices();
    render(<App services={services} />);
    act(() => services.alarm.raise());
    act(() => key("keydown"));
    act(() => key("keyup"));
    expectScreen("welcome");
    act(() => services.alarm.stopFromButton());
    act(() => key("keydown"));
    expectScreen("compose");
    act(() => key("keyup"));
  });

  it("Compose to Phrases and back keeps the Message and the log", () => {
    const services = createServices();
    services.session.setComposer({
      message: "HI",
      log: [{ text: "Good morning", timestamp: 0, spokenAt: 0 }],
      tape: [],
    });
    render(<App services={services} initialScreen="compose" />);
    expect(screen.getByTestId("message-text").textContent).toContain("HI");
    expect(screen.getByTestId("log-entry").textContent).toContain("Good morning");

    const time = virtualTime();
    try {
      // Long hold opens the menu: Space, Delete, Speak, Phrases, ... Three taps, then hold.
      time.longHold();
      const labels = screen.getAllByTestId("menu-item").map((item) => item.querySelector(".action-menu__label")?.textContent);
      expect(labels.indexOf("Phrases")).toBe(3);
      time.tap();
      time.tap();
      time.tap();
      time.hold();
      expectScreen("phrases");

      // A long hold in the top list leaves to Compose.
      time.longHold();
      expectScreen("compose");
    } finally {
      time.restore();
    }
    expect(screen.getByTestId("message-text").textContent).toContain("HI");
    const entries = screen.getAllByTestId("log-entry").map((entry) => entry.textContent);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toContain("Good morning");
    expect(services.session.getComposer().message).toBe("HI");
  });
});
