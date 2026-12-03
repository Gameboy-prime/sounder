// @vitest-environment node
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const UI_DIR = new URL(".", import.meta.url).pathname;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return files(path);
    return /\.(css|tsx)$/.test(name) && !/\.test\.tsx$/.test(name) ? [path] : [];
  });
}

const NAMED =
  "white|black|red|blue|green|yellow|orange|purple|pink|gray|grey|silver|gold|brown|cyan|magenta";
const PATTERNS: readonly [string, RegExp][] = [
  ["hex colour", /#[0-9a-fA-F]{3,8}\b(?![-\w])/g],
  ["rgb()/rgba()", /\brgba?\(/g],
  ["hsl()/hsla()", /\bhsla?\(/g],
  [
    "named colour",
    new RegExp(
      `(?:color|background|fill|stroke|border[\\w-]*|outline|shadow)\\s*[:=]\\s*["']?(?:${NAMED})\\b`,
      "gi",
    ),
  ],
];

describe("design tokens", () => {
  it("keeps every colour in theme.css", () => {
    const offenders: string[] = [];
    for (const file of files(UI_DIR)) {
      if (file.endsWith("theme.css")) continue;
      const text = readFileSync(file, "utf8");
      for (const [label, pattern] of PATTERNS) {
        for (const match of text.matchAll(pattern)) {
          offenders.push(`${relative(UI_DIR, file)}: ${label} "${match[0]}"`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });
});
