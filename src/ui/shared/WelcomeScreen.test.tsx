import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { encode } from "../../engine";
import { defaultKeyboardConfig } from "../../input";
import { resolvePressControl } from "./keyboard-detection";
import type { PressControlSource } from "./keyboard-detection";
import { createPressRig } from "./test-helpers";
import type { PressRig } from "./test-helpers";
import { PressControlContext } from "./usePressControl";
import { WelcomeScreen } from "./WelcomeScreen";

afterEach(() => {
  cleanup();
});

interface Mounted {
  rig: PressRig;
  onWake: ReturnType<typeof vi.fn>;
  container: HTMLElement;
}

/** The control as the App resolves it, for a device with or without a keyboard. */
function controlFor(hasKeyboard: boolean, primary = "Space"): PressControlSource {
  return (activeSource) =>
    resolvePressControl({
      hasKeyboard,
      activeSource,
      keys: { primary, dot: defaultKeyboardConfig.dotKey, dash: defaultKeyboardConfig.dashKey },
      keyingMode: "one-switch",
    });
}

function mount(options: { reducedMotion?: boolean; control?: PressControlSource } = {}): Mounted {
  const rig = createPressRig();
  const onWake = vi.fn();
  const deps = {
    hub: rig.hub,
    clock: rig.clock,
    scheduler: rig.scheduler,
    sound: rig.sound,
    reducedMotion: () => options.reducedMotion ?? false,
  };
  const { container } = render(
    <PressControlContext.Provider value={options.control ?? controlFor(true)}>
      <WelcomeScreen deps={deps} onWake={onWake} />
    </PressControlContext.Provider>,
  );
  return { rig, onWake, container };
}

describe("WelcomeScreen", () => {
  it("keeps the story line, the heading and the accessible name", () => {
    const { container } = mount();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Sounder");
    expect(container.textContent).toContain("The key fell silent in 1999.");
    expect(container.textContent).not.toContain("Press anything");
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
    expect(screen.getByRole("img", { name: "Sounder in Morse code" })).toBeTruthy();
  });

  it("names the space bar and the brass key on a device with a keyboard, on the prompt and the key", () => {
    mount();
    const words = "Press the space bar, or click the brass key";
    expect(screen.getByTestId("welcome-prompt").textContent).toBe(words);
    expect(document.querySelector(".brass-key__hint")?.textContent).toBe(words);
    expect(screen.queryByTestId("key-press-line")).toBeNull();
  });

  it("names the operator's own key in both places", () => {
    mount({ control: controlFor(true, "KeyF") });
    expect(screen.getByTestId("welcome-prompt").textContent).toBe(
      "Press the F key, or click the brass key",
    );
    expect(document.querySelector(".brass-key__hint")?.textContent).toBe(
      "Press the F key, or click the brass key",
    );
  });

  it("names only the brass key on a touch device", () => {
    mount({ control: controlFor(false) });
    expect(screen.getByTestId("welcome-prompt").textContent).toBe("Touch the brass key");
    expect(document.querySelector(".brass-key__hint")?.textContent).toBe("Touch the brass key");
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
