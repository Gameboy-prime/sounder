import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";
import type { Screen } from "./App";
import { CARRY_OVER_KEY } from "./carry-over";
import { createServices } from "./services";
import { fakeAdapter } from "./test-helpers";
import { OFFLINE_READY_SEEN_KEY, WELCOME_CHOICE_KEY } from "../state";

afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
});

function key(type: "keydown" | "keyup", code = "Space"): void {
  window.dispatchEvent(
    new KeyboardEvent(type, { code, key: " ", bubbles: true, cancelable: true }),
  );
}

describe("App", () => {
  it("shows Welcome first; the first press shows the tour and is not keyed", () => {
    render(<App />);
    expect(screen.getByRole("heading", { name: "Sounder" })).toBeTruthy();
    expect(screen.queryByTestId("compose")).toBeNull();

    act(() => key("keydown"));
    act(() => key("keyup"));
    expectScreen("tour");
    expect(screen.getByRole("heading", { name: "One switch. A whole voice." })).toBeTruthy();
    expect(screen.getByTestId("tour-progress").getAttribute("aria-label")).toBe("1 of 4");
  });

  it("a hold on the tour skips to the choices: Try it, Start talking, Show the tour again, Back", () => {
    const time = virtualTime();
    try {
      render(<App services={createServices()} />);
      time.tap();
      expectScreen("tour");
      time.hold();
      expect(screen.getByTestId("welcome-choices")).toBeTruthy();
      expect(screen.getAllByTestId("scan-item-label").map((label) => label.textContent)).toEqual([
        "Try it: a one-minute guide",
        "Start talking",
        "Show the tour again",
        "Back",
      ]);
      expect(
        screen.getByTestId("scan-list").querySelector('[data-highlighted="true"]')?.textContent,
      ).toContain("Try it: a one-minute guide");
    } finally {
      time.restore();
    }
  });

  it("taps through four cards and then shows the choices", () => {
    const time = virtualTime();
    try {
      render(<App services={createServices()} />);
      time.tap();
      for (let card = 1; card <= 4; card++) {
        expectScreen("tour");
        expect(screen.getByTestId("tour-progress").getAttribute("aria-label")).toBe(`${card} of 4`);
        time.tap();
      }
      expect(screen.getByTestId("welcome-choices")).toBeTruthy();
    } finally {
      time.restore();
    }
  });

  it("a long hold on the first card goes back to Welcome", () => {
    const time = virtualTime();
    try {
      render(<App services={createServices()} />);
      time.tap();
      time.longHold();
      expectScreen("welcome");
      expect(screen.getByRole("heading", { name: "Sounder" })).toBeTruthy();
    } finally {
      time.restore();
    }
  });

  it("Back on the choices returns to the last card, and Show the tour again to the first", () => {
    const time = virtualTime();
    try {
      render(<App services={createServices()} />);
      time.tap();
      time.hold();
      time.longHold();
      expectScreen("tour");
      expect(screen.getByTestId("tour-progress").getAttribute("aria-label")).toBe("4 of 4");
      time.hold();
      // Try it, then Start talking, then Show the tour again.
      time.tap();
      time.tap();
      time.hold();
      expectScreen("tour");
      expect(screen.getByTestId("tour-progress").getAttribute("aria-label")).toBe("1 of 4");
      expect(localStorage.getItem(WELCOME_CHOICE_KEY)).toBeNull();
    } finally {
      time.restore();
    }
  });

  it("Start talking stores the choice and opens Compose; the next first press goes straight there", () => {
    const time = virtualTime();
    try {
      render(<App services={createServices()} />);
      time.tap();
      time.hold();
      time.tap();
      time.hold();
      expectScreen("compose");
      expect(JSON.parse(localStorage.getItem(WELCOME_CHOICE_KEY) ?? "null")).toEqual({
        version: 1,
        chosen: "start",
      });
    } finally {
      time.restore();
    }
    cleanup();
    render(<App />);
    act(() => key("keydown"));
    act(() => key("keyup"));
    expectScreen("compose");
  });

  it("Try it stores the choice and opens the guide at its first step", () => {
    const time = virtualTime();
    try {
      render(<App services={createServices()} />);
      time.tap();
      time.hold();
      time.hold();
      expectScreen("learn");
      expect(screen.getByTestId("learn").getAttribute("data-view")).toBe("guide");
      expect(JSON.parse(localStorage.getItem(WELCOME_CHOICE_KEY) ?? "null")).toEqual({
        version: 1,
        chosen: "learn",
      });
    } finally {
      time.restore();
    }
  });

  it("How it works in More replays the tour and returns to Compose with the message unchanged", () => {
    const services = createServices();
    services.session.setComposer({ message: "HI", log: [], tape: [] });
    render(<App services={services} initialScreen="compose" />);
    const time = virtualTime();
    try {
      time.longHold();
      for (let i = 0; i < 6; i++) time.tap();
      time.hold();
      time.hold();
      expectScreen("tour");
      time.tap();
      expect(screen.getByTestId("tour-progress").getAttribute("aria-label")).toBe("2 of 4");
      time.hold();
      expectScreen("compose");
      expect(screen.getByTestId("message-text").textContent).toContain("HI");
      // A replay stores nothing.
      expect(localStorage.getItem(WELCOME_CHOICE_KEY)).toBeNull();
    } finally {
      time.restore();
    }
  });

  it("goes straight to Compose on the first press once a choice is stored, with nothing keyed", () => {
    localStorage.setItem(WELCOME_CHOICE_KEY, JSON.stringify({ version: 1, chosen: "start" }));
    render(<App />);
    act(() => key("keydown"));
    act(() => key("keyup"));
    expect(screen.getByTestId("compose")).toBeTruthy();
    // The press that woke the app left no mark on the tape and no sequence.
    expect(screen.getByTestId("tape").textContent).toContain(
      "Press the space bar. Your dots print here.",
    );
    expect(screen.getByTestId("message-prompt")).toBeTruthy();
    expect(screen.getByTestId("pause-ring").getAttribute("data-waiting")).toBe("false");
  });

  it("moves on the first pointer press too, and shows only one screen", () => {
    render(<App />);
    const target = screen.getByRole("button", { name: /^Key/ });
    const down = new Event("pointerdown", { bubbles: true, cancelable: true });
    Object.assign(down, { pointerId: 7, pointerType: "touch", button: 0 });
    act(() => {
      target.dispatchEvent(down);
    });
    const up = new Event("pointerup", { bubbles: true, cancelable: true });
    Object.assign(up, { pointerId: 7, pointerType: "touch", button: 0 });
    act(() => {
      window.dispatchEvent(up);
    });
    expectScreen("tour");
    expect(screen.queryByRole("heading", { name: "Sounder" })).toBeNull();
  });

  it("wires suggestions, Phrases, More and Alarm: the word-list status is shown and the menu lists every item in order", () => {
    render(<App initialScreen="compose" />);
    const compose = screen.getByTestId("compose");
    expect(["idle", "loading", "ready", "failed"]).toContain(
      compose.getAttribute("data-word-list"),
    );
    // A long hold opens the menu. Step the clock the browser environment reads, keeping it
    // monotonic with the real time already seen.
    const base = performance.now();
    let offset = 0;
    const spy = vi.spyOn(performance, "now").mockImplementation(() => base + offset);
    try {
      act(() => key("keydown"));
      offset = 2500;
      act(() => key("keyup"));
      const labels = screen
        .getAllByTestId("menu-item")
        .map((item) => item.querySelector(".action-menu__label")?.textContent);
      // The menu order: the core items, then More, then Alarm and Close.
      expect(labels).toEqual([
        "Space",
        "Delete",
        "Speak",
        "Phrases",
        "Clear message",
        "Clear learned words",
        "More",
        "Alarm",
        "Close",
      ]);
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
    case "tour":
      expect(screen.getByTestId("tour")).toBeTruthy();
      break;
    case "compose":
      expect(screen.getByTestId("compose")).toBeTruthy();
      break;
    case "phrases":
      expect(screen.getByTestId("phrases")).toBeTruthy();
      break;
    case "learn":
      expect(screen.getByTestId("learn")).toBeTruthy();
      break;
    case "settings":
      expect(screen.getByTestId("settings")).toBeTruthy();
      break;
    case "about":
      expect(screen.getByTestId("about")).toBeTruthy();
      break;
  }
}

/** "Next" on a list. */
const TAP_MS = 150;
/** "Choose" on a list. */
const HOLD_MS = 800;
/** "Back", or open the action menu in Compose. */
const LONG_HOLD_MS = 2500;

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
    tap: () => press(TAP_MS),
    hold: () => press(HOLD_MS),
    longHold: () => press(LONG_HOLD_MS),
    /** A press in two halves, so a test can look at the screen while the switch is down. */
    down: () => act(() => key("keydown")),
    up: (ms: number) => {
      offset += ms;
      act(() => key("keyup"));
      offset += 200;
    },
    restore: () => spy.mockRestore(),
  };
}

describe("App shell: alarm and navigation", () => {
  const SCREENS: readonly Screen[] = [
    "welcome",
    "tour",
    "compose",
    "learn",
    "phrases",
    "settings",
    "about",
  ];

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
      expect(
        screen.getAllByTestId("live-region").some((r) => r.textContent === "Alarm stopped"),
      ).toBe(true);
    });
  }

  for (const name of ["learn", "settings", "about"] as const) {
    it(`a long hold on ${name} returns to Compose, keeping the Message`, () => {
      const services = createServices();
      services.session.setComposer({ message: "HI", log: [], tape: [] });
      render(<App services={services} initialScreen={name} />);
      const time = virtualTime();
      try {
        time.longHold();
      } finally {
        time.restore();
      }
      expectScreen("compose");
      expect(screen.getByTestId("message-text").textContent).toContain("HI");
    });
  }

  it("while the Alarm is active, a press reaches no screen: Welcome stays until the Alarm stops", () => {
    const services = createServices();
    render(<App services={services} />);
    act(() => services.alarm.raise());
    act(() => key("keydown"));
    act(() => key("keyup"));
    expectScreen("welcome");
    expect(screen.queryByTestId("tour")).toBeNull();
    act(() => services.alarm.stopFromButton());
    act(() => key("keydown"));
    act(() => key("keyup"));
    expectScreen("tour");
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
      const labels = screen
        .getAllByTestId("menu-item")
        .map((item) => item.querySelector(".action-menu__label")?.textContent);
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

describe("App shell: offline and update", () => {
  const liveTexts = () =>
    screen.getAllByTestId("live-region").map((region) => region.textContent ?? "");
  const menuLabels = () =>
    screen
      .getAllByTestId("menu-item")
      .map((item) => item.querySelector(".action-menu__label")?.textContent ?? "");
  const highlighted = () =>
    document.querySelector('[data-testid="menu-item"][data-highlighted="true"] .action-menu__label')
      ?.textContent ?? "";

  function renderWithPwa(initialScreen: Screen = "compose") {
    const fake = fakeAdapter();
    const services = createServices({ pwa: fake.adapter });
    render(<App services={services} initialScreen={initialScreen} />);
    return { fake, services };
  }

  it("offline-ready shows the note and announces it once; the next release hides it; focus and Compose are unchanged", () => {
    const { fake } = renderWithPwa();
    expect(fake.calls).toEqual(["start"]);
    expect(screen.getByTestId("app-screen").getAttribute("data-offline-ready")).toBe("false");
    const focused = document.activeElement;
    const composeBefore = screen.getByTestId("compose").innerHTML;

    act(() => fake.offlineReady());
    expect(screen.getByTestId("ready-note").textContent).toBe("Ready offline");
    expect(screen.getByTestId("app-screen").getAttribute("data-offline-ready")).toBe("true");
    expect(liveTexts().filter((text) => text === "Ready offline")).toHaveLength(1);
    expect(document.activeElement).toBe(focused);
    expect(screen.getByTestId("compose").innerHTML).toBe(composeBefore);
    expect(localStorage.getItem(OFFLINE_READY_SEEN_KEY)).toBe("1");

    const time = virtualTime();
    try {
      time.down();
      expect(screen.getByTestId("ready-note")).toBeTruthy();
      time.up(150);
    } finally {
      time.restore();
    }
    expect(screen.queryByTestId("ready-note")).toBeNull();
    // The press was still keyed: a dot is on the tape, so the note did not take the switch.
    expect(screen.getByTestId("tape").textContent).not.toContain(
      "Press the space bar. Your dots print here.",
    );
    expect(liveTexts().filter((text) => text === "Ready offline")).toHaveLength(1);
  });

  it("shows no note when the seen flag is stored", () => {
    localStorage.setItem(OFFLINE_READY_SEEN_KEY, "1");
    const { fake } = renderWithPwa();
    act(() => fake.offlineReady());
    expect(screen.queryByTestId("ready-note")).toBeNull();
    expect(liveTexts()).not.toContain("Ready offline");
    expect(screen.getByTestId("app-screen").getAttribute("data-offline-ready")).toBe("true");
  });

  it("need-refresh with the menu open leaves it alone; the next open has Update ready between Alarm and Close", () => {
    const { fake, services } = renderWithPwa();
    services.session.setComposer({
      message: "HI",
      log: [{ text: "Good morning", timestamp: 0, spokenAt: 5 }],
      tape: [],
    });
    const time = virtualTime();
    try {
      time.longHold();
      time.tap();
      const labelsBefore = menuLabels();
      const highlightBefore = highlighted();
      expect(highlightBefore).not.toBe("");

      act(() => fake.needRefresh());
      expect(screen.getByTestId("app-screen").getAttribute("data-screen")).toBe("compose");
      expect(menuLabels()).toEqual(labelsBefore);
      expect(highlighted()).toBe(highlightBefore);
      expect(liveTexts()).toContain("Update ready in the menu");

      time.longHold(); // close
      time.longHold(); // open again
      const labels = menuLabels();
      const at = labels.indexOf("Update ready");
      expect(at).toBeGreaterThan(0);
      expect(labels[at - 1]).toBe("Alarm");
      expect(labels[at + 1]).toBe("Close");

      for (let i = 0; i < 15 && highlighted() !== "Update ready"; i++) time.tap();
      expect(highlighted()).toBe("Update ready");
      time.hold();
      expect(menuLabels()).toEqual(["Cancel", "Update now"]);
      expect(highlighted()).toBe("Cancel");
      time.tap();
      time.hold(); // Update now
    } finally {
      time.restore();
    }
    expect(fake.calls).toEqual(["start", "applyUpdate"]);
    expect(JSON.parse(sessionStorage.getItem(CARRY_OVER_KEY) ?? "null")).toEqual({
      v: 1,
      message: "HI",
      log: [{ text: "Good morning", spokenAt: 5 }],
    });
  });

  it("starts with the Message and log carried over in sessionStorage, then deletes it", () => {
    sessionStorage.setItem(
      CARRY_OVER_KEY,
      JSON.stringify({ v: 1, message: "Water please", log: [{ text: "Hello", spokenAt: 1 }] }),
    );
    const services = createServices();
    render(<App services={services} initialScreen="compose" />);
    expect(screen.getByTestId("message-text").textContent).toContain("Water please");
    expect(screen.getByTestId("log-entry").textContent).toContain("Hello");
    expect(sessionStorage.getItem(CARRY_OVER_KEY)).toBeNull();
  });
});
