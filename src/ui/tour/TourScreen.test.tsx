import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createSession } from "../../compose";
import { createSettingsStore } from "../../state";
import { memoryStorage } from "../../state/test-helpers";
import { createPressRig } from "../shared/test-helpers";
import type { PressRig } from "../shared/test-helpers";
import { TOUR_CARDS } from "./tour-cards";
import type { TourExit } from "./tour-nav";
import { TourScreen } from "./TourScreen";

afterEach(cleanup);

function mount(
  card = 0,
  reducedMotion = false,
): { rig: PressRig; onExit: (exit: TourExit) => void } {
  const rig = createPressRig();
  const onExit = vi.fn<(exit: TourExit) => void>();
  const deps = {
    hub: rig.hub,
    clock: rig.clock,
    scheduler: rig.scheduler,
    sound: rig.sound,
    session: createSession(),
    settings: createSettingsStore(memoryStorage()),
    reducedMotion: () => reducedMotion,
  };
  render(<TourScreen deps={deps} mode="first-run" card={card} onExit={onExit} />);
  return { rig, onExit };
}

describe("TourScreen", () => {
  it("shows each card's headline and lines", () => {
    TOUR_CARDS.forEach((content, card) => {
      cleanup();
      mount(card);
      expect(screen.getByRole("heading", { level: 3 }).textContent).toBe(content.headline);
      for (const line of content.lines) expect(screen.getByText(line)).toBeTruthy();
    });
  });

  it("titles the screen How Sounder works and shows four marks with the current one filled", () => {
    mount(2);
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("How Sounder works");
    const progress = screen.getByTestId("tour-progress");
    expect(progress.getAttribute("aria-label")).toBe("3 of 4");
    const marks = [...progress.querySelectorAll(".tour-progress__mark")];
    expect(marks.map((mark) => mark.getAttribute("data-current"))).toEqual([
      "false",
      "false",
      "true",
      "false",
    ]);
  });

  it("labels the hold meter's zones Next, Skip and Back", () => {
    mount();
    const names = [...document.querySelectorAll("[data-zone-name]")].map(
      (zone) => zone.textContent,
    );
    expect(names.join(" ")).toMatch(/Next/);
    expect(names.join(" ")).toMatch(/Skip/);
    expect(names.join(" ")).toMatch(/Back/);
  });

  it("names the Menu zone on card 4, not a number of seconds", () => {
    mount(3);
    const text = screen.getByTestId("tour-card").textContent ?? "";
    expect(text).toContain("until the meter reaches Menu");
    expect(text).not.toMatch(/\d+ seconds/);
  });

  it("draws the illustration as a labelled picture with a Demonstration caption", () => {
    mount(2);
    expect(screen.getByRole("img", { name: /Four dots print on the tape/ })).toBeTruthy();
    expect(screen.getByText("Demonstration")).toBeTruthy();
  });

  it("shows the complete illustration at once under reduced motion", () => {
    mount(3, true);
    expect(document.querySelector(".scene__spoken-line")?.textContent).toBe("Hello");
    expect(document.querySelector(".scene__menu-item.is-highlighted")?.textContent).toBe("Speak");
  });

  it("moves to the next card on a tap and calls onExit on a hold", () => {
    const { rig, onExit } = mount();
    act(() => rig.press(120));
    expect(screen.getByTestId("tour-progress").getAttribute("aria-label")).toBe("2 of 4");
    act(() => rig.press(720));
    expect(onExit).toHaveBeenCalledWith({ type: "choices" });
  });
});
