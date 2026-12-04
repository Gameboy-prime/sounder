import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { useSyncExternalStore } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { ALARM_SPEECH } from "./alarm-controller";
import type { AlarmController } from "./alarm-controller";
import {
  ALARM_LET_GO_TEXT,
  ALARM_SOUND_UNAVAILABLE_TEXT,
  ALARM_SPEECH_UNAVAILABLE_TEXT,
  STOP_METER_TEXT,
  alarmInstruction,
  alarmSoundBlockedText,
} from "./alarm-text";
import { AlarmOverlay } from "./AlarmOverlay";
import { DEFAULT_PRESS_CONTROL } from "../shared/keyboard-detection";
import { createAlarmRig } from "./test-helpers";
import type { AlarmRig } from "./test-helpers";

afterEach(cleanup);

/** Renders the overlay while the Alarm is active, as the App will. */
function Harness({
  controller,
  reducedMotion,
}: {
  controller: AlarmController;
  reducedMotion?: boolean;
}) {
  const snapshot = useSyncExternalStore(
    controller.subscribe,
    controller.getSnapshot,
    controller.getSnapshot,
  );
  if (!snapshot.active) return <p data-testid="no-alarm">No alarm</p>;
  return (
    <AlarmOverlay
      controller={controller}
      snapshot={snapshot}
      reducedMotion={reducedMotion ?? false}
    />
  );
}

function raised(options?: { speechAvailable?: boolean; reducedMotion?: boolean }): AlarmRig {
  const rig = createAlarmRig(
    options?.speechAvailable === undefined ? {} : { speechAvailable: options.speechAvailable },
  );
  render(<Harness controller={rig.controller} reducedMotion={options?.reducedMotion ?? false} />);
  act(() => rig.controller.raise());
  return rig;
}

function stopButton(): HTMLElement {
  return screen.getByRole("button", { name: "Stop alarm" });
}

describe("AlarmOverlay", () => {
  it("is a modal alertdialog named by the heading and described by the instruction", () => {
    raised();
    const dialog = screen.getByRole("alertdialog", { name: "Help needed" });
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect(screen.getByRole("heading", { name: "Help needed" })).toBeTruthy();
    expect(dialog.getAttribute("aria-describedby")).toBe("alarm-instruction");
    expect(document.getElementById("alarm-instruction")?.textContent).toBe(
      alarmInstruction(DEFAULT_PRESS_CONTROL),
    );
  });

  it("announces the raise once through role=alert", () => {
    raised();
    const alerts = screen.getAllByRole("alert");
    expect(alerts).toHaveLength(1);
    expect(alerts[0]?.textContent).toBe("Help needed. The alarm is sounding.");
  });

  it("speaks once after it has rendered", () => {
    const rig = raised();
    expect(rig.speaker.spoken).toEqual([ALARM_SPEECH]);
  });

  it("moves focus to the dialog and restores it after unmount", () => {
    const rig = createAlarmRig();
    const outside = document.createElement("button");
    outside.textContent = "Outside";
    document.body.appendChild(outside);
    outside.focus();
    render(<Harness controller={rig.controller} />);
    act(() => rig.controller.raise());
    expect(document.activeElement).toBe(screen.getByRole("alertdialog"));
    expect(document.activeElement).not.toBe(stopButton());
    act(() => rig.controller.stopFromButton());
    expect(screen.getByTestId("no-alarm")).toBeTruthy();
    expect(document.activeElement).toBe(outside);
    outside.remove();
  });

  it("a click with detail 0 and the Space key do not stop it", () => {
    const rig = raised();
    act(() => {
      fireEvent.click(stopButton(), { detail: 0 });
    });
    act(() => {
      fireEvent.keyDown(stopButton(), { key: " ", code: "Space" });
      fireEvent.keyUp(stopButton(), { key: " ", code: "Space" });
    });
    act(() => {
      fireEvent.keyDown(stopButton(), { key: "f", code: "KeyF" });
      fireEvent.keyDown(stopButton(), { key: "j", code: "KeyJ" });
    });
    expect(rig.controller.getSnapshot().active).toBe(true);
    expect(screen.getByRole("alertdialog")).toBeTruthy();
  });

  it("a pointer click stops it", () => {
    const rig = raised();
    act(() => {
      fireEvent.click(stopButton(), { detail: 1 });
    });
    expect(rig.controller.getSnapshot().active).toBe(false);
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(rig.sound.calls).toContain("stopAlarm");
  });

  it("Enter stops it", () => {
    const rig = raised();
    act(() => {
      fireEvent.keyDown(stopButton(), { key: "Enter", code: "Enter" });
    });
    expect(rig.controller.getSnapshot().active).toBe(false);
  });

  it("the body is the switch target and the stop button is outside it", () => {
    raised();
    const body = screen.getByTestId("alarm-body");
    expect(body.getAttribute("data-switch-target")).toBe("true");
    expect(body.contains(stopButton())).toBe(false);
    expect(body.contains(screen.getByRole("heading", { name: "Help needed" }))).toBe(true);
  });

  it("shows no status line while the sound plays", () => {
    raised();
    expect(screen.queryByTestId("alarm-sound-status")).toBeNull();
    expect(screen.queryByTestId("alarm-speech-status")).toBeNull();
  });

  it("shows the unavailable line, then the blocked line, then neither once playing", () => {
    const rig = raised();
    act(() => rig.sound.setAlarmStatus("unavailable"));
    expect(screen.getByTestId("alarm-sound-status").textContent).toBe(ALARM_SOUND_UNAVAILABLE_TEXT);
    act(() => rig.sound.setAlarmStatus("blocked"));
    expect(screen.getByTestId("alarm-sound-status").textContent).toBe(
      alarmSoundBlockedText(DEFAULT_PRESS_CONTROL),
    );
    // The heading, instruction and button stay whatever the status.
    expect(screen.getByRole("heading", { name: "Help needed" })).toBeTruthy();
    expect(screen.getByText(alarmInstruction(DEFAULT_PRESS_CONTROL))).toBeTruthy();
    expect(stopButton()).toBeTruthy();
    act(() => rig.sound.setAlarmStatus("playing"));
    expect(screen.queryByTestId("alarm-sound-status")).toBeNull();
    expect(rig.controller.getSnapshot().active).toBe(true);
  });

  it("shows the speech line when speech is unavailable", () => {
    const rig = raised({ speechAvailable: false });
    expect(screen.getByTestId("alarm-speech-status").textContent).toBe(
      ALARM_SPEECH_UNAVAILABLE_TEXT,
    );
    expect(rig.speaker.spoken).toEqual([]);
  });

  it("runs the border band without reduced motion, and has no animation class with it", () => {
    raised();
    expect(screen.getByTestId("alarm-band").className).toContain("alarm-overlay__band--pulse");
    cleanup();
    raised({ reducedMotion: true });
    expect(screen.getByTestId("alarm-band").className).not.toContain("pulse");
    expect(screen.getByRole("alertdialog").className).toContain("alarm-overlay--reduced-motion");
  });

  it("shows the stop meter with its text only while a press begun during the Alarm is down", () => {
    const rig = raised();
    expect(screen.queryByText(STOP_METER_TEXT)).toBeNull();
    act(() => rig.down());
    expect(screen.getByText(STOP_METER_TEXT)).toBeTruthy();
    const bar = screen.getByRole("progressbar", { name: STOP_METER_TEXT });
    expect(bar.getAttribute("aria-valuenow")).toBe("0");
    act(() => rig.advance(Math.round(rig.longHoldMs / 2)));
    expect(Number(bar.getAttribute("aria-valuenow"))).toBeCloseTo(50, -1);
    act(() => rig.up());
    expect(screen.queryByText(STOP_METER_TEXT)).toBeNull();
    expect(screen.getByRole("alertdialog")).toBeTruthy();
  });

  it("fills the stop meter in steps with reduced motion", () => {
    const rig = raised({ reducedMotion: true });
    act(() => rig.down());
    act(() => rig.advance(Math.round(rig.longHoldMs * 0.4)));
    const bar = screen.getByRole("progressbar", { name: STOP_METER_TEXT });
    expect(bar.getAttribute("data-step")).toBe("1");
    expect(bar.getAttribute("aria-valuenow")).toBe("25");
  });

  it("hides when a long hold reaches the long hold, while the switch is still down", () => {
    const rig = raised();
    act(() => rig.down());
    act(() => rig.advance(rig.longHoldMs));
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("tells the operator to let go while a press from before the Alarm is down", () => {
    const rig = createAlarmRig();
    rig.controller.screenHub.subscribe((event) => {
      if (event.type === "down") rig.controller.raise();
    });
    render(<Harness controller={rig.controller} />);
    act(() => rig.down());
    expect(screen.getByTestId("alarm-let-go").textContent).toBe(ALARM_LET_GO_TEXT);
    expect(screen.queryByText(STOP_METER_TEXT)).toBeNull();
    act(() => rig.up());
    expect(screen.queryByTestId("alarm-let-go")).toBeNull();
  });

  it("stays through a long idle time", () => {
    const rig = raised();
    act(() => {
      rig.clock.set(rig.clock.now() + 120_000);
      rig.scheduler.runFrame();
    });
    expect(screen.getByRole("alertdialog")).toBeTruthy();
  });

  it("alarm.css uses tokens only, the declared type size and a once-a-second band", () => {
    const css = readFileSync(join(__dirname, "alarm.css"), "utf8");
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(css).not.toMatch(/\brgba?\(|\bhsla?\(/i);
    expect(css).toMatch(/\.alarm-overlay\s*\{[^}]*position:\s*fixed;[^}]*inset:\s*0;/);
    expect(css).toMatch(/\.alarm-overlay\s*\{[^}]*background-color:\s*var\(--color-ink\)/);
    expect(css).toMatch(/\.alarm-overlay__heading\s*\{[^}]*color:\s*var\(--color-alarm\)/);
    expect(css).toMatch(
      /\.alarm-overlay__heading\s*\{[^}]*font-size:\s*clamp\(64px, 14vw, 160px\)/,
    );
    expect(css).not.toMatch(/nowrap[^}]*\}[^{]*\.alarm-overlay__heading/);
    expect(css).toMatch(/\.alarm-overlay__instruction\s*\{[^}]*color:\s*var\(--color-paper\)/);
    expect(css).toMatch(
      /\.alarm-overlay__stop\s*\{[^}]*min-width:\s*48px;[^}]*min-height:\s*48px;/,
    );
    expect(css).toMatch(/animation:\s*alarm-band 2s steps\(1, end\) infinite/);
  });
});
