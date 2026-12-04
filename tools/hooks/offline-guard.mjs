#!/usr/bin/env node
/**
 * Offline guard: enforces "no network at runtime" (tech.md) on one source file.
 *
 * Fails, naming the file and line, when a file under src/ uses fetch, XMLHttpRequest,
 * WebSocket, EventSource or sendBeacon, or imports from an http or https URL.
 * Comments and string contents are ignored, so prose that mentions `fetch` passes.
 *
 * Usage: node tools/hooks/offline-guard.mjs <file>
 * Exit 0: clean, or not a TypeScript file under src/. Exit 1: violations or bad usage.
 *
 * Limits: a scanner, not a parser. Regular-expression literals are not recognised, and
 * `globalThis["fetch"]` (a string key) is not caught.
 */
import { readFileSync, existsSync } from "node:fs";
import { pathToFileURL } from "node:url";

/** Words matched on code with comments and string contents blanked out. */
const API_RULES = [
  { name: "fetch", pattern: /(?<![.\w$])fetch\b/g },
  { name: "fetch", pattern: /\b(?:window|globalThis|self)\s*\.\s*fetch\b/g },
  { name: "XMLHttpRequest", pattern: /\bXMLHttpRequest\b/g },
  { name: "WebSocket", pattern: /\bWebSocket\b/g },
  { name: "EventSource", pattern: /\bEventSource\b/g },
  { name: "sendBeacon", pattern: /\bsendBeacon\b/g },
];

/** Matched on code with only comments blanked out, so the string is still there. */
const URL_IMPORT = /\b(?:from|import)\s*\(?\s*["'`]https?:\/\//gi;

function blank(ch) {
  return ch === "\n" || ch === "\r" ? ch : " ";
}

/**
 * Returns two views of the source with every character kept in place, so offsets and line
 * numbers match the original:
 *  - `code`: comments blanked, strings intact.
 *  - `bare`: comments blanked and the inside of strings and template text blanked.
 */
export function stripSource(source) {
  const code = [];
  const bare = [];
  const stack = [{ kind: "code", depth: 0 }];
  const n = source.length;
  let i = 0;

  const keep = (ch) => {
    code.push(ch);
    bare.push(ch);
  };
  const comment = (ch) => {
    code.push(blank(ch));
    bare.push(blank(ch));
  };
  const text = (ch) => {
    code.push(ch);
    bare.push(blank(ch));
  };

  while (i < n) {
    const top = stack[stack.length - 1];
    const ch = source[i];
    const next = source[i + 1];

    if (top.kind === "template") {
      if (ch === "\\") {
        text(ch);
        if (i + 1 < n) text(next);
        i += 2;
      } else if (ch === "`") {
        keep(ch);
        stack.pop();
        i += 1;
      } else if (ch === "$" && next === "{") {
        keep(ch);
        keep(next);
        stack.push({ kind: "code", depth: 0 });
        i += 2;
      } else {
        text(ch);
        i += 1;
      }
      continue;
    }

    if (ch === "/" && next === "/") {
      while (i < n && source[i] !== "\n") comment(source[i++]);
    } else if (ch === "/" && next === "*") {
      comment(source[i++]);
      comment(source[i++]);
      while (i < n && !(source[i] === "*" && source[i + 1] === "/")) comment(source[i++]);
      if (i < n) {
        comment(source[i++]);
        comment(source[i++]);
      }
    } else if (ch === '"' || ch === "'") {
      keep(ch);
      i += 1;
      while (i < n && source[i] !== ch && source[i] !== "\n") {
        if (source[i] === "\\" && i + 1 < n) text(source[i++]);
        text(source[i++]);
      }
      if (i < n && source[i] === ch) keep(source[i++]);
    } else if (ch === "`") {
      keep(ch);
      stack.push({ kind: "template" });
      i += 1;
    } else if (ch === "{") {
      top.depth += 1;
      keep(ch);
      i += 1;
    } else if (ch === "}") {
      if (top.depth === 0 && stack.length > 1) stack.pop();
      else top.depth -= 1;
      keep(ch);
      i += 1;
    } else {
      keep(ch);
      i += 1;
    }
  }
  return { code: code.join(""), bare: bare.join("") };
}

function lineOf(text, index) {
  let line = 1;
  for (let i = 0; i < index; i += 1) if (text[i] === "\n") line += 1;
  return line;
}

/** Returns `{ line, message }` for every network use in `source`, in line order. */
export function findViolations(source) {
  const { code, bare } = stripSource(source);
  const found = [];
  for (const { name, pattern } of API_RULES) {
    for (const match of bare.matchAll(pattern)) {
      found.push({ line: lineOf(bare, match.index), message: `${name} is a network call` });
    }
  }
  for (const match of code.matchAll(URL_IMPORT)) {
    found.push({ line: lineOf(code, match.index), message: "import from an http or https URL" });
  }
  const seen = new Set();
  return found
    .sort((a, b) => a.line - b.line)
    .filter((violation) => {
      const key = `${violation.line}:${violation.message}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

/** True for a TypeScript file under a `src` folder. */
export function isGuarded(file) {
  return /(^|[\\/])src[\\/].*\.tsx?$/.test(file);
}

/**
 * Checks one file. Returns `{ ok, lines }`, where `lines` are the report lines.
 * `read` is injectable so tests need no files.
 */
export function checkFile(file, read = (f) => readFileSync(f, "utf8")) {
  if (!isGuarded(file)) return { ok: true, lines: [] };
  const source = read(file);
  const lines = source.split("\n");
  const violations = findViolations(source).map(
    (violation) =>
      `${file}:${violation.line}: ${violation.message}: ${(lines[violation.line - 1] ?? "").trim()}`,
  );
  return { ok: violations.length === 0, lines: violations };
}

function main(argv) {
  const file = argv[2];
  if (!file || file.includes("{{")) {
    console.error(`offline-guard: expected a file path, got "${file ?? ""}".`);
    return 1;
  }
  if (!existsSync(file)) return 0; // deleted or renamed since the save
  const { ok, lines } = checkFile(file);
  if (ok) return 0;
  console.error("No network at runtime (tech.md). Remove these before going on:");
  for (const line of lines) console.error(line);
  return 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = main(process.argv);
}
