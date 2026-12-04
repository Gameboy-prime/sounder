import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { ComposeScreen } from "./ComposeScreen";
import { createSession } from "../../compose";
import { coreMenuItems } from "./menu-registry";
import { createRig } from "./test-helpers";
import type { Rig } from "./test-helpers";

afterEach(cleanup);

const DOT = 100;
const DASH = 600;
const LONG = 2000;

function mount(rig: Rig, alarmStopped: { id: number; text: string } | null = null) {
  return render(
    <ComposeScreen
      alarmStopped={alarmStopped}
      deps={{
        hub: rig.hub,
        clock: rig.clock,
        wallClock: rig.wallClock,
        scheduler: rig.scheduler,
        speaker: rig.speaker,
        sound: rig.sound,
        settings: rig.settings,
        menuRegistry: coreMenuItems,
        // Its own session, so this screen's controller shares nothing with the rig's controller.
        session: createSession(),
      }}
    />,
  );
}

describe("ComposeScreen", () => {
  it("says Alarm stopped in the status line in place of the last announcement", () => {
    mount(createRig(), { id: 1, text: "Alarm stopped" });
    expect(screen.getByTestId("status").textContent).toBe("Alarm stopped");
  });

  it("shows no stop line when the Alarm has not just stopped", () => {
    mount(createRig(), null);
    expect(screen.getByTestId("status").textContent).toBe("Ready");
  });
  it("lays out header, log, message and suggestions on the left, and tree, tape and controls on the right", () => {
    const rig = createRig();
    const { container } = mount(rig);
    const classes = (selector: string) =>
      [...container.querySelectorAll(selector)].map((d) => d.className);
    expect(classes(".compose__col--left > div")).toEqual([
      "compose__header",
      "compose__log",
      "compose__message",
      "compose__suggestions",
    ]);
    expect(classes(".compose__col--right > div")).toEqual([
      "compose__tree",
      "compose__tape",
      "compose__controls screen__controls",
    ]);
    expect(classes(".compose__controls > div")).toEqual([
      "meter-row",
      "compose__status",
      "compose__key",
    ]);
    // One page wrapper holds both columns, so the desktop layout can put them side by side.
    expect(container.querySelectorAll(".compose__page > .compose__col")).toHaveLength(2);
  });

  it("has a header with the wordmark, chips and a Compose heading", () => {
    mount(createRig());
    expect(screen.getByText("Sounder")).toBeTruthy();
    expect(screen.getByTestId("chip-source")).toBeTruthy();
    expect(screen.getByTestId("chip-speed")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Compose");
  });

  it("teaches the first letter while the message is empty", () => {
    mount(createRig());
    expect(screen.getByTestId("message-prompt").textContent).toBe("Press the space bar once for E");
    expect(screen.getByText("Choose Speak to add a message here.")).toBeTruthy();
  });

  it("uses semantic landmarks and one h1", () => {
    mount(createRig());
    expect(screen.getByRole("main")).toBeTruthy();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  });

  it("shows the keyed letter in the message and says it in the status line", () => {
    const rig = createRig();
    mount(rig);
    act(() => {
      rig.press(DOT);
      rig.settle(2000);
    });
    expect(screen.getByTestId("message-text").textContent).toBe("E");
    expect(screen.getByTestId("status").textContent).toBe("Letter E");
    expect(screen.getByTestId("status").getAttribute("aria-live")).toBe("polite");
  });

  it("explains missing speech and keeps the spoken message in large type", () => {
    const rig = createRig({ speechAvailable: false });
    mount(rig);
    expect(screen.getByTestId("speech-unavailable").textContent).toMatch(/no speaking voice/);
    act(() => {
      rig.press(DOT);
      rig.settle(2000);
      rig.press(LONG);
      rig.press(DOT);
      rig.press(DOT);
      rig.press(DASH);
    });
    expect(screen.getByTestId("log-entry").className).toContain("log__entry--large");
    expect(screen.getByTestId("log-entry").textContent).toBe("E");
  });

  it("keeps 'nothing to say' visible until the next press", () => {
    const rig = createRig();
    mount(rig);
    act(() => {
      rig.press(LONG);
      rig.press(DOT);
      rig.press(DOT);
      rig.press(DASH);
    });
    expect(screen.getByTestId("nothing-to-say")).toBeTruthy();
    act(() => rig.settle(60_000));
    expect(screen.getByTestId("nothing-to-say")).toBeTruthy();
    act(() => rig.press(DOT));
    expect(screen.queryByTestId("nothing-to-say")).toBeNull();
  });

  it("opens the action menu over the screen on a long hold", () => {
    const rig = createRig();
    mount(rig);
    act(() => rig.press(LONG));
    expect(screen.getByTestId("action-menu")).toBeTruthy();
    expect(screen.getByTestId("status").textContent).toContain("Menu open");
  });

  it("reserves an empty suggestion strip", () => {
    mount(createRig());
    expect(screen.getByTestId("suggestions").children).toHaveLength(0);
  });

  it("has no decorative Halloween imagery or literal colours in its sources", () => {
    const dirs = ["src/ui/compose", "src/ui/shared"].map((d) => join(process.cwd(), d));
    const files = dirs.flatMap((dir) =>
      readdirSync(dir)
        .filter((f) => /\.(tsx|css)$/.test(f) && !f.includes(".test."))
        .map((f) => join(dir, f)),
    );
    expect(files.length).toBeGreaterThan(10);
    for (const file of files) {
      if (file.endsWith("WelcomeScreen.tsx")) continue; // Welcome predates this spec
      const source = readFileSync(file, "utf8");
      expect(source, file).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(source, file).not.toMatch(/\brgba?\(|\bhsla?\(/);
      expect(source, file).not.toMatch(/ghost|pumpkin|cobweb/i);
    }
  });

  it("flashes nothing: the only endless animation is the slow caret, under reduced motion it is off", () => {
    const css = readFileSync(join(process.cwd(), "src/ui/compose/compose.css"), "utf8");
    expect(css.length).toBeGreaterThan(1000);
    const endless = [...css.matchAll(/animation:([^;]*infinite[^;]*);/g)].map((m) => m[1] ?? "");
    expect(endless).toHaveLength(1);
    const [only] = endless;
    expect(only).toContain("caret-blink");
    // One cycle of at least 1.2 s is under one blink a second, well below three a second.
    expect(Number(/([\d.]+)s/.exec(only ?? "")?.[1])).toBeGreaterThanOrEqual(1.2);
    expect(css).toMatch(/\.reduced-motion \.message__caret\s*\{\s*animation:\s*none/);
    expect(css).toMatch(
      /prefers-reduced-motion: reduce\)[\s\S]*\.message__caret\s*\{\s*animation:\s*none/,
    );
    expect(css).not.toMatch(/pulse|glow|flash/i);
  });

  // Changed in final-polish: the lamp glow is a Signature_Moment, declared once in
  // signature-moments.css, so its reduced-motion and High contrast gates are read there.
  it("has no glow under reduced motion or in High contrast", () => {
    const css = readFileSync(join(process.cwd(), "src/ui/shared/signature-moments.css"), "utf8");
    expect(css).toMatch(/\.motion-reduced \.tree-glows\s*\{\s*display:\s*none/);
    expect(css).toMatch(
      /prefers-reduced-motion: reduce\)[\s\S]*\.tree-glows\s*\{\s*display:\s*none/,
    );
    expect(css).toMatch(/\.theme-high-contrast \.tree-glows\s*\{\s*display:\s*none/);
  });
});

describe("ComposeScreen with suggestions", () => {
  it("shows the word-list status and passes suggestions to the strip", async () => {
    const rig = createRig({
      suggestions: { loadWordList: () => Promise.reject(new Error("offline")) },
    });
    const { container } = render(
      <ComposeScreen
        deps={{
          hub: rig.hub,
          clock: rig.clock,
          wallClock: rig.wallClock,
          scheduler: rig.scheduler,
          speaker: rig.speaker,
          sound: rig.sound,
          settings: rig.settings,
          menuRegistry: coreMenuItems,
          session: createSession(),
          ...(rig.suggestions ? { suggestions: rig.suggestions } : {}),
        }}
      />,
    );
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(container.querySelector("[data-testid='compose']")?.getAttribute("data-word-list")).toBe(
      "failed",
    );
    expect(screen.getByTestId("word-list-unavailable").textContent).toBe(
      "Word suggestions are not available on this device. Use shorthand, or reload to try again.",
    );
    // T then Y keys "Ty", whose shorthand expansion works without the word list.
    act(() => {
      rig.hub.emit({
        type: "down",
        switchId: "primary",
        source: "keyboard",
        timestamp: rig.clock.now(),
      });
      rig.clock.set(rig.clock.now() + 720);
      rig.hub.emit({
        type: "up",
        switchId: "primary",
        source: "keyboard",
        timestamp: rig.clock.now(),
      });
      rig.settle(1010);
    });
    for (const ms of [720, 240, 720, 720]) {
      act(() => {
        rig.hub.emit({
          type: "down",
          switchId: "primary",
          source: "keyboard",
          timestamp: rig.clock.now(),
        });
        rig.clock.set(rig.clock.now() + ms);
        rig.hub.emit({
          type: "up",
          switchId: "primary",
          source: "keyboard",
          timestamp: rig.clock.now(),
        });
        rig.settle(240);
      });
    }
    act(() => rig.settle(1010));
    expect(screen.getByTestId("message-text").textContent).toBe("Ty");
    expect(screen.getAllByTestId("suggestion-pill").map((p) => p.textContent)).toEqual([
      "ty\u2192Thank you, shorthand",
    ]);
  });

  it("marks the word list off when no service is wired", () => {
    const { container } = mount(createRig());
    expect(container.querySelector("[data-testid='compose']")?.getAttribute("data-word-list")).toBe(
      "off",
    );
  });
});
