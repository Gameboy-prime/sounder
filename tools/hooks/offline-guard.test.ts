// @vitest-environment node
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { checkFile, findViolations, isGuarded } from "./offline-guard.mjs";

const lines = (source: string) => findViolations(source).map((violation) => violation.line);

describe("offline-guard: findViolations", () => {
  it("passes ordinary code", () => {
    expect(findViolations("export const add = (a: number, b: number) => a + b;\n")).toEqual([]);
  });

  it.each([
    ["fetch call", 'const r = await fetch("/x");'],
    ["window.fetch", "window.fetch(url);"],
    ["globalThis.fetch", "globalThis.fetch(url);"],
    ["XMLHttpRequest", "const x = new XMLHttpRequest();"],
    ["WebSocket", 'const s = new WebSocket("wss://x");'],
    ["EventSource", 'new EventSource("/events");'],
    ["sendBeacon", 'navigator.sendBeacon("/log", data);'],
    ["fetch inside a template expression", "const s = `${fetch(u)}`;"],
  ])("fails on %s", (_name, source) => {
    expect(lines(source)).toEqual([1]);
  });

  it.each([
    ["import from", 'import x from "https://cdn.example.com/x.js";'],
    ["http import", "import { y } from 'http://example.com/y.js';"],
    ["side-effect import", 'import "https://example.com/z.js";'],
    ["dynamic import", 'const m = await import("https://example.com/m.js");'],
    ["re-export", 'export * from "https://example.com/all.js";'],
  ])("fails on %s of a URL", (_name, source) => {
    expect(lines(source)).toEqual([1]);
  });

  it("reports the line of each violation", () => {
    const source = ["const a = 1;", "", "fetch(a);", "const b = 2;", "new WebSocket(b);"].join(
      "\n",
    );
    expect(lines(source)).toEqual([3, 5]);
  });

  it("keeps line numbers after multi-line comments and templates", () => {
    const source = ["/*", " * one", " */", "const t = `a", "b`;", "fetch(t);"].join("\n");
    expect(lines(source)).toEqual([6]);
  });

  it("ignores comments, strings, and property names that only look like network calls", () => {
    const source = [
      "// we never call fetch(url) here",
      "/* new WebSocket(x) */",
      'const label = "fetch the next item";',
      "const url = 'https://example.com/docs'; // a link, not an import",
      "const t = `uses XMLHttpRequest`;",
      "cache.fetch(key);",
      'import { a } from "./local";',
    ].join("\n");
    expect(findViolations(source)).toEqual([]);
  });

  it("does not let a URL in a string start a comment", () => {
    const source = ['const u = "https://example.com/a";', "fetch(u);"].join("\n");
    expect(lines(source)).toEqual([2]);
  });
});

describe("offline-guard: checkFile", () => {
  it("names the file and line, and quotes the line", () => {
    const result = checkFile("src/x/a.ts", () => "const a = 1;\nawait fetch(a);\n");
    expect(result.ok).toBe(false);
    expect(result.lines).toEqual(["src/x/a.ts:2: fetch is a network call: await fetch(a);"]);
  });

  it("passes a clean file and skips files outside src/", () => {
    expect(checkFile("src/x/a.ts", () => "export const a = 1;\n")).toEqual({ ok: true, lines: [] });
    expect(checkFile("tools/x.ts", () => "fetch(1)")).toEqual({ ok: true, lines: [] });
    expect(isGuarded("src/ui/App.tsx")).toBe(true);
    expect(isGuarded("src/ui/theme.css")).toBe(false);
  });
});

describe("offline-guard: command line", () => {
  const dir = mkdtempSync(join(tmpdir(), "offline-guard-"));
  mkdirSync(join(dir, "src"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  const script = join(process.cwd(), "tools/hooks/offline-guard.mjs");
  const run = (file: string) => spawnSync("node", [script, file], { encoding: "utf8" });

  it("exits 0 for a clean file", () => {
    const file = join(dir, "src", "clean.ts");
    writeFileSync(file, "export const ok = true;\n");
    expect(run(file).status).toBe(0);
  });

  it("exits 1 and names the file and line for a file that fetches", () => {
    const file = join(dir, "src", "bad.ts");
    writeFileSync(file, "export const ok = true;\nexport const go = () => fetch('/x');\n");
    const result = run(file);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(`${file}:2: fetch is a network call`);
  });

  it("exits 1 for an unreplaced template variable and 0 for a missing file", () => {
    expect(run("{{filePath}}").status).toBe(1);
    expect(run(join(dir, "src", "gone.ts")).status).toBe(0);
  });
});
