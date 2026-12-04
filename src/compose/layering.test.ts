/**
 * Layering and source-scan checks for the compose-screen spec (structure.md, tech.md).
 * Reads source files as text, so a rule broken in any file fails here.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import * as engine from "../engine";
import * as input from "../input";

const ROOT = process.cwd();

function listFiles(dir: string): string[] {
  const full = join(ROOT, dir);
  return readdirSync(full).flatMap((name) => {
    const path = join(full, name);
    if (statSync(path).isDirectory()) return listFiles(join(dir, name));
    return [join(dir, name)];
  });
}

const isTest = (file: string) =>
  /\.(test|property\.test)\.(ts|tsx)$/.test(file) || /test-helpers\.ts$/.test(file);
const production = (dir: string, pattern = /\.(ts|tsx)$/) =>
  listFiles(dir).filter((f) => pattern.test(f) && !isTest(f));
const read = (file: string) => readFileSync(join(ROOT, file), "utf8");
const imports = (source: string): string[] =>
  [...source.matchAll(/from\s+"([^"]+)"/g)].map((m) => m[1] ?? "");

describe("layering", () => {
  it("src/compose imports only src/engine and itself, and no React", () => {
    for (const file of production("src/compose")) {
      for (const spec of imports(read(file))) {
        expect(
          spec.startsWith("./") || /^\.\.\/engine(\/|$)/.test(spec),
          `${file} imports ${spec}`,
        ).toBe(true);
      }
    }
  });

  it("src/compose/suggest imports only its own files, with no React and no DOM globals", () => {
    const files = production("src/compose/suggest");
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const source = read(file);
      for (const spec of imports(source)) {
        expect(/^\.\/[^/]+$/.test(spec), `${file} imports ${spec}`).toBe(true);
      }
      const code = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
      expect(code, file).not.toMatch(
        /\breact\b|\bwindow\b|\bdocument\b|\bnavigator\b|\blocalStorage\b|Math\.random/,
      );
    }
  });

  it("src/state does not import src/ui or React", () => {
    for (const file of production("src/state")) {
      for (const spec of imports(read(file))) {
        expect(spec, file).not.toMatch(/\/ui(\/|$)|^react/);
      }
    }
  });

  it("no file in src/state, production or test, imports src/compose", () => {
    const files = listFiles("src/state").filter((file) => /\.(ts|tsx)$/.test(file));
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      for (const spec of imports(read(file))) {
        expect(spec, `${file} imports ${spec}`).not.toMatch(/(^|\/)compose(\/|$)/);
      }
    }
  });

  it("src/speech does not import src/ui, src/compose or React", () => {
    for (const file of production("src/speech")) {
      for (const spec of imports(read(file))) {
        expect(spec, file).not.toMatch(/\/ui(\/|$)|\/compose(\/|$)|^react/);
      }
    }
  });

  it("components call no codec, classifier, keyer or timing function directly", () => {
    for (const file of production("src/ui", /\.tsx$/)) {
      const source = read(file);
      expect(source, file).not.toMatch(
        /\b(decode|classify|classifyPress|effectiveTiming|keyerReduce|scanReduce)\b\s*\(/,
      );
    }
  });

  it("screen controllers reach the keyer through keyWithSession and read presses through scanGesture", () => {
    const controllers = production("src/ui", /-controller\.ts$/);
    expect(controllers.length).toBeGreaterThan(0);
    for (const file of controllers) {
      expect(read(file), `${file} calls the engine directly`).not.toMatch(
        /\b(decode|classify|classifyPress|effectiveTiming|keyerReduce|scanReduce)\b\s*\(/,
      );
    }
  });

  it("nothing reads the clock or sets a timer outside the injected clock", () => {
    const dirs = ["src/compose", "src/speech", "src/state", "src/ui", "src/engine"];
    for (const file of dirs.flatMap((d) => production(d))) {
      const source = read(file)
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/^\s*\/\/.*$/gm, "");
      expect(source, file).not.toMatch(
        /\bDate\.now\b|\bperformance\.now\b|\bsetTimeout\b|\bsetInterval\b/,
      );
    }
  });

  it("makes no network request at runtime", () => {
    for (const file of production("src")) {
      const source = read(file)
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/^\s*\/\/.*$/gm, "");
      expect(source, file).not.toMatch(
        /\bfetch\s*\(|XMLHttpRequest|\bWebSocket\b|sendBeacon|EventSource/,
      );
    }
  });

  it("only load-word-list.ts references the word list, and only through import()", () => {
    for (const file of production("src")) {
      const source = read(file);
      if (!/["']\.\/word-list["']|data\/word-list["']/.test(source)) continue;
      expect(file.replace(/\\/g, "/"), "only the loader may reference word-list").toBe(
        "src/data/load-word-list.ts",
      );
      expect(source).toMatch(/import\(\s*["']\.\/word-list["']\s*\)/);
      expect(source).not.toMatch(/from\s+["']\.\/word-list["']/);
    }
    expect(read("src/data/index.ts")).not.toMatch(/["']\.\/word-list["']/);
  });

  it("imports nothing from another origin", () => {
    for (const file of production("src")) {
      const source = read(file);
      expect(source, file).not.toMatch(/import\(\s*["'`]https?:/);
      expect(source, file).not.toMatch(/from\s+["']https?:/);
    }
  });

  it("src/data imports nothing from other src folders", () => {
    for (const file of production("src/data")) {
      for (const spec of [
        ...imports(read(file)),
        ...[...read(file).matchAll(/import\(\s*"([^"]+)"/g)].map((m) => m[1] ?? ""),
      ]) {
        expect(/^\.\/[^/]+$/.test(spec), `${file} imports ${spec}`).toBe(true);
      }
    }
  });

  it("src/engine/alarm-machine.ts imports nothing outside the engine", () => {
    const specs = imports(read("src/engine/alarm-machine.ts"));
    for (const spec of specs) {
      expect(/^\.\/[^/]+$/.test(spec), `alarm-machine.ts imports ${spec}`).toBe(true);
    }
  });

  it("src/state/phrases*.ts import nothing from src/ui", () => {
    const files = production("src/state").filter((f) => /[\\/]phrases[^\\/]*\.ts$/.test(f));
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      for (const spec of imports(read(file))) {
        expect(spec, file).not.toMatch(/\/ui(\/|$)/);
      }
    }
  });

  it("src/ui/alarm and src/ui/phrases do not import src/app", () => {
    const files = [...production("src/ui/alarm"), ...production("src/ui/phrases")];
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      for (const spec of imports(read(file))) {
        expect(spec, file).not.toMatch(/(^|\/)app(\/|$)/);
      }
    }
  });

  it("the alarm and phrases modules and the sound files read no clock and set no timer", () => {
    const files = [
      ...production("src/engine").filter((f) => /[\\/]alarm-machine[^\\/]*$/.test(f)),
      ...production("src/state").filter((f) => /[\\/]phrases[^\\/]*$/.test(f)),
      ...production("src/ui/phrases"),
      ...production("src/ui/alarm"),
      "src/speech/sound-service.ts",
      "src/speech/alarm-sound.ts",
    ];
    expect(files).toContain(join("src/engine", "alarm-machine.ts"));
    for (const file of files) {
      const source = read(file)
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/^\s*\/\/.*$/gm, "");
      expect(source, file).not.toMatch(
        /\bDate\.now\b|\bperformance\.now\b|\bsetTimeout\b|\bsetInterval\b/,
      );
    }
  });

  it("the pure first-impressions modules import no React, DOM, speech, state or app code and read no clock", () => {
    const pure = [
      "src/ui/tour/tour-nav.ts",
      "src/ui/tour/tour-cards.ts",
      "src/ui/tour/illustrations.ts",
      "src/ui/shared/demo-timeline.ts",
    ];
    for (const file of pure) {
      const source = read(file);
      for (const spec of imports(source)) {
        expect(spec, `${file} imports ${spec}`).not.toMatch(
          /^react|\/speech(\/|$)|\/state(\/|$)|(^|\/)app(\/|$)|^\.\.\/\.\.\/input/,
        );
      }
      const code = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
      expect(code, file).not.toMatch(
        /\bwindow\b|\bdocument\b|\bnavigator\b|\blocalStorage\b|\bDate\.now\b|\bperformance\.now\b|\bsetTimeout\b|\bsetInterval\b|\brequestAnimationFrame\b/,
      );
    }
  });

  it("the hint sequence imports only types from src/state, no React, no DOM and no clock", () => {
    const file = "src/ui/compose/hint-sequence.ts";
    const source = read(file);
    for (const spec of imports(source)) {
      expect(spec, `${file} imports ${spec}`).toMatch(/^\.\.\/\.\.\/state$/);
    }
    expect(source).toMatch(/import type \{[^}]*\} from "\.\.\/\.\.\/state"/);
    const code = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    expect(code, file).not.toMatch(
      /\bwindow\b|\bdocument\b|\bnavigator\b|\blocalStorage\b|\bDate\.now\b|\bperformance\.now\b|\bsetTimeout\b|\bsetInterval\b|\brequestAnimationFrame\b/,
    );
  });

  it("the Welcome and tour controllers are connectors: they are scanned with the other controllers", () => {
    const controllers = production("src/ui", /-controller\.ts$/).map((f) => f.replace(/\\/g, "/"));
    expect(controllers).toContain("src/ui/tour/tour-controller.ts");
    expect(controllers).toContain("src/ui/shared/welcome-controller.ts");
  });

  it("the action menu component never special-cases suggestions", () => {
    expect(read("src/ui/compose/ActionMenu.tsx")).not.toMatch(/suggestion/i);
  });

  it("src/engine and src/input keep their public exports", () => {
    expect(Object.keys(engine).sort()).toEqual(
      [
        "MAX_HISTORY",
        "SUPPORTED_CHARS",
        "alarmHoldElapsed",
        "alarmReduce",
        "buildTargets",
        "classify",
        "classifyPress",
        "clampTimingConfig",
        "currentTarget",
        "decode",
        "defaultTimingConfig",
        "effectiveTiming",
        "encode",
        "initialAlarmState",
        "initialKeyerState",
        "keyerReduce",
        "lessonReduce",
        "normalise",
        "resetAdaptive",
        "scanReduce",
        "startGuide",
        "startLesson",
        "updateAdaptive",
        "updateListLength",
      ].sort(),
    );
    expect(Object.keys(input).sort()).toEqual(
      [
        "createBrowserEnvironment",
        "createGamepadSource",
        "createHaptics",
        "createKeyboardSource",
        "createPointerSource",
        "createSwitchHub",
        "defaultGamepadConfig",
        "defaultKeyboardConfig",
        "isStrayKey",
        "switchTargetProps",
      ].sort(),
    );
  });
});
