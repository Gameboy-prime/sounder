import { afterEach, describe, expect, it, vi } from "vitest";
import { createBrowserEnvironment } from "./browser-environment";

describe("createBrowserEnvironment", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns every field", () => {
    const env = createBrowserEnvironment();
    expect(typeof env.clock.now()).toBe("number");
    expect(typeof env.scheduler.requestFrame).toBe("function");
    expect(typeof env.windowTarget.addEventListener).toBe("function");
    expect(typeof env.documentTarget.addEventListener).toBe("function");
    expect(["visible", "hidden"]).toContain(env.documentTarget.visibilityState);
    expect(typeof env.gamepadEventTarget.addEventListener).toBe("function");
    expect(typeof env.gamepadProvider).toBe("function");
  });

  it("drops null gamepad slots and normalises connected and buttons", () => {
    vi.stubGlobal("navigator", {
      getGamepads: () => [
        null,
        {
          index: 1,
          connected: true,
          buttons: [{ pressed: true, touched: true, value: 1 }, { pressed: false }],
        },
        { index: 2, connected: false, buttons: [] },
      ],
    });
    const env = createBrowserEnvironment();
    expect(env.gamepadProvider()).toEqual([
      { index: 1, connected: true, buttons: [{ pressed: true }, { pressed: false }] },
      { index: 2, connected: false, buttons: [] },
    ]);
  });

  it("the scheduler runs a callback on the next frame and can cancel it", () => {
    const callbacks: Array<() => void> = [];
    const cancelled: number[] = [];
    vi.stubGlobal("requestAnimationFrame", (callback: () => void) => callbacks.push(callback));
    vi.stubGlobal("cancelAnimationFrame", (id: number) => cancelled.push(id));
    const env = createBrowserEnvironment();
    let ran = 0;
    const cancel = env.scheduler.requestFrame(() => ran++);
    callbacks[0]?.();
    expect(ran).toBe(1);
    cancel();
    expect(cancelled).toEqual([1]);
  });
});

describe("input layer source scan", () => {
  const FORBIDDEN = [
    "Date.now",
    "performance.now",
    "setTimeout",
    "setInterval",
    "requestAnimationFrame",
    "window",
    "document",
    "navigator",
  ];
  // Vite inlines every module in this folder as text, so the scan needs no filesystem access.
  const raw = import.meta.glob<string>("./*.ts", { query: "?raw", import: "default", eager: true });
  const files = new Map(
    Object.entries(raw)
      .map(([path, text]) => [path.replace("./", ""), text] as const)
      .filter(
        ([name]) =>
          !name.endsWith(".test.ts") &&
          name !== "test-helpers.ts" &&
          name !== "browser-environment.ts",
      ),
  );
  const sources = [...files.keys()];

  /** Drops comments and string literals so prose and selectors do not count as code. */
  function code(text: string): string {
    return text
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/\/\/.*$/gm, "")
      .replace(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`/g, '""');
  }

  it("finds the module files", () => {
    expect(sources).toEqual(
      expect.arrayContaining(["hub.ts", "keyboard-source.ts", "pointer-source.ts"]),
    );
  });

  it.each(sources)("%s uses no browser global, timer or clock", (name) => {
    const text = code(files.get(name) ?? "");
    for (const word of FORBIDDEN) {
      expect(
        new RegExp(`(?<![\\w.])${word.replace(".", "\\.")}\\b`).test(text),
        `${name} uses ${word}`,
      ).toBe(false);
    }
  });

  it.each(sources)("%s imports only from this folder", (name) => {
    const text = files.get(name) ?? "";
    const imports = [...text.matchAll(/from\s+"([^"]+)"/g)].map((m) => m[1] as string);
    for (const spec of imports) expect(spec.startsWith("./"), `${name} imports ${spec}`).toBe(true);
  });
});
