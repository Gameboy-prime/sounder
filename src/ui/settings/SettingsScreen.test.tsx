import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { createSession } from "../../compose";
import { createFakeSpeaker } from "../../speech";
import { createFakeSound } from "../../speech/test-helpers";
import { createSettingsStore } from "../../state";
import { memoryStorage } from "../../state/test-helpers";
import { AboutScreen } from "../about/AboutScreen";
import { createFakeClock, createFakeScheduler, createFakeScreenHub } from "../shared/test-helpers";
import { SettingsScreen } from "./SettingsScreen";
import type { SettingsControllerDeps } from "./settings-controller";

afterEach(cleanup);

/** "Next" on a list. */
const TAP_MS = 150;
/** "Choose" on a list. */
const HOLD_MS = 800;

function deps() {
  const hub = createFakeScreenHub();
  const clock = createFakeClock(1000);
  const value: SettingsControllerDeps = {
    hub,
    switches: { setEnabledSources: () => undefined },
    keys: { addEventListener: () => undefined, removeEventListener: () => undefined },
    clock,
    scheduler: createFakeScheduler(),
    speaker: createFakeSpeaker(),
    sound: createFakeSound(),
    settings: createSettingsStore(memoryStorage()),
    session: createSession(),
    vibrationSupported: false,
    systemTheme: () => "telegraph",
    data: {
      "clear-log": () => undefined,
      "clear-learned": () => undefined,
      "reset-all": () => undefined,
    },
  };
  const press = (ms: number) =>
    act(() => {
      const at = clock.now();
      hub.emit({ type: "down", switchId: "primary", source: "keyboard", timestamp: at });
      clock.set(at + ms);
      hub.emit({ type: "up", switchId: "primary", source: "keyboard", timestamp: at + ms });
      clock.set(at + ms + 300);
    });
  return { value, press };
}

describe("Settings screen", () => {
  it("shows no label on the top list, 'Settings' over a group and the group over a row's list", () => {
    const { value, press } = deps();
    const { container } = render(<SettingsScreen deps={value} />);
    const label = () => container.querySelector(".switch-screen__eyebrow")?.textContent ?? null;
    const title = () => screen.getByTestId("screen-title").textContent ?? "";
    // The top list: "Settings" with no label above it.
    expect(title()).toBe("Settings");
    expect(label()).toBeNull();
    // Every group: its own title, under "Settings".
    const groups = screen.getAllByTestId("scan-item").length - 1;
    for (let group = 0; group < groups; group++) {
      for (let i = 0; i < group; i++) press(TAP_MS);
      press(HOLD_MS);
      expect(label()).toBe("Settings");
      expect(label()?.toLowerCase()).not.toBe(title().toLowerCase());
      press(2500); // long hold: back to the top list
      expect(label()).toBeNull();
      // Back on the top list the highlight is on the group just left; return to the first.
      for (let i = group; i < groups; i++) press(TAP_MS);
    }
  });

  it("is all scan list and brass key: no input, select, textarea or range control", () => {
    const { value, press } = deps();
    const { container } = render(<SettingsScreen deps={value} />);
    press(TAP_MS);
    press(HOLD_MS); // Timing
    press(HOLD_MS); // the Unit editor
    expect(screen.getByTestId("value-ruler")).toBeTruthy();
    expect(container.querySelector("input, select, textarea")).toBeNull();
  });

  it("shows each row's current value beside its label", () => {
    const { value, press } = deps();
    render(<SettingsScreen deps={value} />);
    press(TAP_MS);
    press(HOLD_MS);
    const unit = screen.getAllByTestId("scan-item")[0];
    expect(unit?.textContent).toContain("Unit");
    expect(unit?.querySelector('[data-testid="scan-item-value"]')?.textContent).toBe(
      "5 wpm · 240 ms",
    );
  });
});

describe("About screen", () => {
  it("shows the disclaimer, the privacy promise and the version", () => {
    const { value } = deps();
    render(<AboutScreen deps={{ ...value }} onLeave={() => undefined} />);
    expect(
      screen.getByText(
        "Sounder is not a medical device. Do not rely on it as the only way to call for help.",
      ),
    ).toBeTruthy();
    expect(
      screen.getByText(
        "Everything you write stays on this device. Sounder sends nothing over the network.",
      ),
    ).toBeTruthy();
    expect(screen.getByTestId("about-version").textContent).toMatch(/^Version \d+\.\d+\.\d+$/);
  });
});
