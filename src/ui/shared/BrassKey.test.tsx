import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { BrassKey } from "./BrassKey";
import type { SwitchSource } from "../../input";
import { resolvePressControl } from "./keyboard-detection";
import type { PressControlSource } from "./keyboard-detection";
import { PressControlContext } from "./usePressControl";

afterEach(cleanup);

describe("BrassKey", () => {
  it("is a switch target with a text name", () => {
    render(<BrassKey pressed={false} activeSource={null} />);
    const key = screen.getByRole("button");
    expect(key.getAttribute("data-switch-target")).toBe("true");
    expect(key.textContent).toContain("Key");
    expect(key.textContent).toContain("Tap: dot · Hold: dash · Hold longer: menu");
    expect(screen.getByRole("button", { name: /^Key/ })).toBe(key);
  });
  it("shows depressed and raised states", () => {
    const { rerender } = render(<BrassKey pressed={false} activeSource="keyboard" />);
    const key = screen.getByRole("button");
    expect(key.getAttribute("data-pressed")).toBe("false");
    rerender(<BrassKey pressed activeSource="keyboard" />);
    expect(key.getAttribute("data-pressed")).toBe("true");
    expect(key.className).toContain("brass-key--down");
    expect(key.getAttribute("aria-pressed")).toBe("true");
  });
  it("shows another screen's gesture hint when given one", () => {
    const { container } = render(
      <BrassKey
        pressed={false}
        activeSource={null}
        hint="Tap: next · Hold: choose · Hold longer: back"
      />,
    );
    expect(container.querySelector(".brass-key__hint")?.textContent).toBe(
      "Tap: next · Hold: choose · Hold longer: back",
    );
    expect(screen.getByRole("button", { name: /^Key/ }).textContent).toContain("Hold longer: back");
  });
});

describe("BrassKey plate", () => {
  it("says what each gesture does under a round knob, with the source pill on the plate", () => {
    const { container } = render(<BrassKey pressed={false} activeSource="keyboard" />);
    expect(container.querySelector(".brass-key__hint")?.textContent).toBe(
      "Tap: dot · Hold: dash · Hold longer: menu",
    );
    expect(screen.getByTestId("key-knob").getAttribute("aria-hidden")).toBe("true");
    expect(screen.getByTestId("active-source").className).toContain("brass-key__source");
    expect(
      container.querySelector(".brass-key")?.contains(screen.getByTestId("active-source")),
    ).toBe(true);
  });

  it("keeps its accessible name starting with Key, including the gestures", () => {
    render(<BrassKey pressed={false} activeSource="keyboard" />);
    const name = screen.getByRole("button").textContent ?? "";
    expect(name.startsWith("Key.")).toBe(true);
    expect(name).toContain("Hold longer: menu");
  });

  it("drops 3 px at once on press, with no transition, and returns with a short one", () => {
    const css = readFileSync(join(process.cwd(), "src/ui/compose/compose.css"), "utf8");
    const down = /\.brass-key--down \{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(down).toContain("translateY(3px)");
    expect(down).toContain("transition: none");
    expect(down).not.toContain("inset 0 2px 0"); // the lighter top edge is gone
    const base = /\n\.brass-key \{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(base).toMatch(/transition: transform (\d+)ms linear/);
    expect(Number(/transform (\d+)ms/.exec(base)?.[1])).toBeLessThanOrEqual(80);
    expect(css).toMatch(/\.reduced-motion \.brass-key[^{]*\{[^}]*transition: none/);
  });

  it("gives the knob an inner shadow when pressed", () => {
    const css = readFileSync(join(process.cwd(), "src/ui/compose/compose.css"), "utf8");
    expect(/\.brass-key--down \.brass-key__knob \{([^}]*)\}/.exec(css)?.[1]).toContain(
      "inset 0 4px 8px",
    );
  });
});

describe("BrassKey names", () => {
  it("names the active source", () => {
    const { rerender } = render(<BrassKey pressed={false} activeSource="pointer" />);
    expect(screen.getByTestId("active-source").textContent).toBe("Touch or mouse");
    rerender(<BrassKey pressed={false} activeSource="gamepad" />);
    expect(screen.getByTestId("active-source").textContent).toBe("Gamepad");
    rerender(<BrassKey pressed={false} activeSource={null} />);
    expect(screen.getByTestId("active-source").textContent).toBe("Any switch");
  });

  it("names the key itself, not the device, when the keyboard is in use", () => {
    render(<BrassKey pressed={false} activeSource="keyboard" />);
    expect(screen.getByTestId("active-source").textContent).toBe("Space bar");
  });
});

describe("BrassKey press line", () => {
  function withControl(hasKeyboard: boolean, source: SwitchSource | null) {
    const resolve: PressControlSource = (activeSource) =>
      resolvePressControl({
        hasKeyboard,
        activeSource,
        keys: { primary: "Space", dot: "KeyF", dash: "KeyJ" },
        keyingMode: "one-switch",
      });
    render(
      <PressControlContext.Provider value={resolve}>
        <BrassKey pressed={false} activeSource={source} />
      </PressControlContext.Provider>,
    );
  }

  it("says 'Space bar or click' above the gestures with a keyboard", () => {
    withControl(true, null);
    const line = screen.getByTestId("key-press-line");
    expect(line.textContent).toBe("Space bar or click");
    const hint = document.querySelector(".brass-key__hint");
    expect(
      line.compareDocumentPosition(hint as Node) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("says 'Touch' on a touch device without a keyboard", () => {
    withControl(false, null);
    expect(screen.getByTestId("key-press-line").textContent).toBe("Touch");
  });

  it("adds nothing for a game controller", () => {
    withControl(true, "gamepad");
    expect(screen.queryByTestId("key-press-line")).toBeNull();
    expect(screen.getByTestId("active-source").textContent).toBe("Gamepad");
  });

  it("leaves the line out where the screen says it in its one label", () => {
    render(
      <BrassKey pressed={false} activeSource={null} hint="Press the space bar" pressLine={null} />,
    );
    expect(screen.queryByTestId("key-press-line")).toBeNull();
  });

  it("is part of the key's accessible name", () => {
    withControl(true, null);
    expect(screen.getByRole("button").textContent).toContain("Space bar or click");
  });
});
