import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { encode } from "../../engine";
import { createSettingsStore } from "../../state";
import { memoryStorage } from "../../state/test-helpers";
import { createPressRig } from "./test-helpers";
import type { PressRig } from "./test-helpers";
import { WelcomeScreen } from "./WelcomeScreen";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

interface Mounted {
  rig: PressRig;
  onWake: ReturnType<typeof vi.fn>;
  container: HTMLElement;
}

function mount(options: { reducedMotion?: boolean; touchOnly?: boolean } = {}): Mounted {
  if (options.touchOnly) {
    vi.stubGlobal("navigator", { maxTouchPoints: 5 });
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query === "(pointer: coarse)",
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
  }
  const rig = createPressRig();
  const onWake = vi.fn();
  const deps = {
    hub: rig.hub,
    clock: rig.clock,
    scheduler: rig.scheduler,
    sound: rig.sound,
    settings: createSettingsStore(memoryStorage()),
    reducedMotion: () => options.reducedMotion ?? false,
  };
  const { container } = render(<WelcomeScreen deps={deps} onWake={onWake} />);
  return { rig, onWake, container };
}

describe("WelcomeScreen", () => {
  it("keeps the words, the heading and the accessible name", () => {
    const { container } = mount();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Sounder");
    expect(container.textContent).toContain("The key fell silent in 1999.");
    expect(container.textContent).toContain("Press anything to wake it.");
    expect(screen.getByRole("main").getAttribute("aria-label")).toBe("Welcome to Sounder");
  });

  it("draws a fine brass rule under the wordmark", () => {
    mount();
    const rule = screen.getByTestId("welcome-rule");
    expect(rule.getAttribute("aria-hidden")).toBe("true");
    const heading = screen.getByRole("heading", { level: 1 });
    expect(heading.compareDocumentPosition(rule) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("writes SOUNDER in Morse with the dots and bars the engine gives", () => {
    const { container } = mount();
    const expected = [..."SOUNDER"].flatMap((char) => encode(char)[0] ?? []);
    const drawn = [...container.querySelectorAll("[data-mark]")].map((n) =>
      n.getAttribute("data-mark"),
    );
    expect(drawn).toEqual(expected.map((element) => (element === "dot" ? "dot" : "dash")));
    expect(drawn).toHaveLength(18);
  });

  it("puts the demonstration after the wordmark and the story, then the prompt, then the key", () => {
    mount();
    const order = [
      screen.getByRole("heading", { level: 1 }),
      screen.getByText(/The key fell silent/),
      screen.getByTestId("scene"),
      screen.getByTestId("welcome-prompt"),
      screen.getByRole("button", { name: /^Key/ }),
    ];
    for (let i = 1; i < order.length; i++) {
      const previous = order[i - 1];
      const next = order[i];
      if (!previous || !next) throw new Error("missing element");
      expect(
        previous.compareDocumentPosition(next) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    }
  });

  it("labels the demonstration for screen readers and says what it is on screen", () => {
    mount();
    expect(
      screen.getByRole("img", {
        name: "Demonstration: four taps and two taps write HI, and Sounder says it",
      }),
    ).toBeTruthy();
    expect(screen.getByText("Demonstration")).toBeTruthy();
  });

  it("labels the Morse wordmark once, not once per mark", () => {
    mount();
    expect(screen.getByRole("img", { name: "SOUNDER in Morse code" })).toBeTruthy();
  });

  it("names the space bar and the brass key on a device with a keyboard", () => {
    mount();
    expect(screen.getByTestId("welcome-prompt").textContent).toBe(
      "Press the space bar, or press the brass key",
    );
  });

  it("names only the brass key on a touch device", () => {
    mount({ touchOnly: true });
    expect(screen.getByTestId("welcome-prompt").textContent).toBe("Press the brass key");
  });

  it("shows the whole demonstration as one still frame under reduced motion", () => {
    const { rig, container } = mount({ reducedMotion: true });
    expect(container.querySelector(".scene__spoken-line")?.textContent).toBe("Hi");
    expect(screen.getByTestId("message-text").textContent).toBe("Hi");
    expect(container.querySelectorAll(".tape__letter")).toHaveLength(2);
    expect(rig.scheduler.pending).toBe(0);
  });

  it("starts empty and writes the message as the clock moves", () => {
    const { rig, container } = mount();
    expect(container.querySelector(".scene__spoken-line")).toBeNull();
    act(() => {
      rig.clock.set(rig.clock.now() + 9000);
      rig.scheduler.runFrame();
    });
    expect(container.querySelector(".scene__spoken-line")?.textContent).toBe("Hi");
  });

  it("stops the demonstration at the first press and wakes on its release", () => {
    const { rig, onWake, container } = mount();
    act(() => {
      rig.clock.set(rig.clock.now() + 4300);
      rig.scheduler.runFrame();
    });
    const before = container.querySelector(".message__text")?.textContent;
    act(() => rig.down());
    act(() => {
      rig.clock.set(rig.clock.now() + 6000);
      rig.scheduler.runFrame();
    });
    expect(container.querySelector(".message__text")?.textContent).toBe(before);
    expect(onWake).not.toHaveBeenCalled();
    act(() => rig.up(100));
    expect(onWake).toHaveBeenCalledTimes(1);
  });

  it("has one button, the key, and the picture of it is not a second switch", () => {
    const { container } = mount();
    expect(screen.getAllByRole("button")).toHaveLength(1);
    const picture = container.querySelector(".brass-key--picture");
    expect(picture?.getAttribute("aria-hidden")).toBe("true");
    expect(picture?.hasAttribute("data-switch-target")).toBe(false);
    expect(container.querySelectorAll("a, input, select, textarea")).toHaveLength(0);
  });

  it("hides the lamp from assistive technology", () => {
    mount();
    expect(screen.getByTestId("welcome-lamp").getAttribute("aria-hidden")).toBe("true");
  });
});
