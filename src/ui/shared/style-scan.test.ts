// @vitest-environment node
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Every screen reads one set of tokens: one type scale, one radius scale, the spacing scale, one
 * scan highlight, and no press-path motion longer than 150 ms. This test reads the stylesheets
 * under src/ui as text (no CSS engine is needed to see a literal value), so a new screen cannot
 * quietly bring its own sizes, and a second copy of the highlight cannot appear.
 */

const UI_DIR = new URL("..", import.meta.url).pathname;
const MAX_PRESS_PATH_MS = 150;

interface Declaration {
  readonly file: string;
  readonly selector: string;
  readonly property: string;
  readonly value: string;
}

/** A literal value allowed because the content or the viewport decides it, with the reason. */
interface StyleException {
  readonly file: string;
  readonly selector: string;
  readonly property: string;
  readonly reason: string;
}

/** The only literals allowed outside the scales. At most 25, each one still in use. */
const STYLE_EXCEPTIONS: readonly StyleException[] = [
  {
    file: "alarm/alarm.css",
    selector: ".alarm-overlay__heading",
    property: "font-size",
    reason: "The alarm heading fills the width of the screen, so the viewport decides its size.",
  },
  {
    file: "compose/compose.css",
    selector: ".pause-ring__svg",
    property: "margin",
    reason: "Pulls the 32 px ring into the 14 px meter row; it is the ring's own geometry.",
  },
  {
    file: "compose/compose.css",
    selector: ".action-menu--dense:has(.action-menu__item:nth-child(12)) .action-menu__list",
    property: "gap",
    reason: "Twelve rows must still fit above the key at 360 by 640, so the gap is one pixel.",
  },
  {
    file: "learn/learn.css",
    selector: ".keying__letter",
    property: "font-size",
    reason: "The target letter has its own size, set by the room the short phone leaves it.",
  },
  {
    file: "settings/settings.css",
    selector: ".number-editor__value",
    property: "font-size",
    reason: "The pending value is the one focal point and grows with the viewport.",
  },
  {
    file: "shared/welcome.css",
    selector: ".welcome-title",
    property: "font-size",
    reason: "The wordmark is display type that follows the viewport, larger than any text step.",
  },
  {
    file: "shared/welcome.css",
    selector: ".welcome-screen .scene .message__text, .welcome-screen .scene .message__prompt",
    property: "font-size",
    reason: "The demonstration's message is drawn at the size its picture is built for.",
  },
];

/** Motion longer than 150 ms that is not on the press path, each with the reason. */
const DURATION_EXCEPTIONS: readonly { file: string; selector: string; reason: string }[] = [
  {
    file: "alarm/alarm.css",
    selector: ".alarm-overlay__band--pulse",
    reason: "The alarm's border changes once a second, well under three times a second.",
  },
  {
    file: "compose/compose.css",
    selector: ".message__caret",
    reason: "The caret blinks slowly where the next letter goes; it never answers a press.",
  },
  {
    file: "shared/signature-moments.css",
    selector: ".paper-slip",
    reason:
      "The slip lifts after Speak has begun and the log entry is shown, so it delays nothing; 300 ms, and absent when reduced.",
  },
  {
    file: "shared/welcome.css",
    selector: ".welcome-screen:not(.reduced-motion) .welcome-reveal",
    reason: "The Welcome reveal plays once on load, before any press, and is absent when reduced.",
  },
];

function cssFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return cssFiles(path);
    return name.endsWith(".css") ? [path] : [];
  });
}

/** Reads every `property: value` of a stylesheet with the selector of the rule it sits in. */
function declarations(file: string): Declaration[] {
  const text = readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const found: Declaration[] = [];
  const stack: string[] = [];
  let buffer = "";
  const flush = (): void => {
    const colon = buffer.indexOf(":");
    const selector = [...stack].reverse().find((prelude) => !prelude.startsWith("@")) ?? "";
    if (colon > 0 && stack.length > 0) {
      found.push({
        file: relative(UI_DIR, file),
        selector: selector.replace(/\s+/g, " ").trim(),
        property: buffer.slice(0, colon).trim(),
        value: buffer
          .slice(colon + 1)
          .replace(/!important/, "")
          .trim(),
      });
    }
    buffer = "";
  };
  for (const char of text) {
    if (char === "{") {
      stack.push(buffer.trim());
      buffer = "";
    } else if (char === "}") {
      flush();
      stack.pop();
    } else if (char === ";") {
      flush();
    } else {
      buffer += char;
    }
  }
  return found;
}

/** The value with every `var(...)` taken out, so only literals are left to look at. */
function withoutVars(value: string): string {
  let out = "";
  for (let at = 0; at < value.length;) {
    if (!value.startsWith("var(", at)) {
      out += value[at++];
      continue;
    }
    let depth = 0;
    let end = at + 3;
    for (; end < value.length; end++) {
      if (value[end] === "(") depth++;
      if (value[end] === ")" && --depth === 0) break;
    }
    at = end + 1;
    out += "_";
  }
  return out;
}

const SCALED_PROPERTY =
  /^(font-size|border-radius|padding(-[a-z]+)?|margin(-[a-z]+)?|gap|row-gap|column-gap)$/;
// Viewport units are not listed: a size that follows the viewport is computed, not a literal.
const LENGTH = /(?<![\w-])-?\d*\.?\d+(?:px|rem|em|ch|%)/g;

function literalLengths(declaration: Declaration): string[] {
  const lengths = withoutVars(declaration.value).match(LENGTH) ?? [];
  return lengths.filter((length) => {
    if (Number.parseFloat(length) === 0) return false;
    // A pill and a circle are shapes, not sizes.
    if (declaration.property === "border-radius" && /^(999px|50%)$/.test(length)) return false;
    // A one-pixel overlap is the visually-hidden idiom and a hairline's own width.
    return !(declaration.property.startsWith("margin") && length === "-1px");
  });
}

const ALL = cssFiles(UI_DIR).flatMap((file) => declarations(file));
const key = (d: { file: string; selector: string; property: string }): string =>
  `${d.file} | ${d.selector} | ${d.property}`;

describe("style scan: one scale for every screen", () => {
  const offenders = ALL.filter(
    (d) => SCALED_PROPERTY.test(d.property) && literalLengths(d).length > 0,
  );
  const allowed = new Set(STYLE_EXCEPTIONS.map(key));

  it("sets font-size, border-radius, padding, margin and gap from the tokens", () => {
    const loose = offenders.filter((d) => !allowed.has(key(d))).map((d) => `${key(d)}: ${d.value}`);
    expect(loose).toEqual([]);
  });

  it("keeps the list of exceptions short and every entry in use", () => {
    expect(STYLE_EXCEPTIONS.length).toBeLessThanOrEqual(25);
    const used = new Set(offenders.map(key));
    expect(STYLE_EXCEPTIONS.filter((e) => !used.has(key(e))).map(key)).toEqual([]);
    expect(STYLE_EXCEPTIONS.filter((e) => e.reason.trim() === "").map(key)).toEqual([]);
  });

  it("writes the scan highlight ring once, in scan-list.css", () => {
    const copies = ALL.filter(
      (d) => /inset\s+0\s+0\s+0\s+4px/.test(d.value) && !d.file.endsWith("scan-list.css"),
    );
    expect(copies.map(key)).toEqual([]);
  });

  it("writes the keyboard focus ring once, in theme.css, and reads it everywhere else", () => {
    const copies = ALL.filter(
      (d) =>
        d.property === "outline" &&
        !/var\(--focus-ring-width\)/.test(d.value) &&
        d.value !== "none",
    );
    expect(copies.map(key)).toEqual([]);
  });
});

describe("style scan: nothing moves slowly", () => {
  const theme = ALL.filter((d) => d.file === "theme.css");
  const tokens = new Map(theme.map((d) => [d.property, d.value]));

  /** The longest time in a transition or animation value, in ms, with duration tokens read. */
  function longestMs(value: string): number {
    const resolved = value.replace(/var\((--[\w-]+)[^)]*\)/g, (_, name: string) => {
      return tokens.get(name) ?? "";
    });
    const times = [...resolved.matchAll(/(?<![\w.-])(\d*\.?\d+)(ms|s)\b/g)];
    return Math.max(0, ...times.map((t) => Number(t[1]) * (t[2] === "s" ? 1000 : 1)));
  }

  const MOTION = /^(transition|animation)(-duration)?$/;
  const slow = ALL.filter((d) => MOTION.test(d.property) && longestMs(d.value) > MAX_PRESS_PATH_MS);

  it("keeps every transition and animation to 150 ms, except the named ones", () => {
    const named = new Set(DURATION_EXCEPTIONS.map((e) => `${e.file} | ${e.selector}`));
    const loose = slow.filter((d) => !named.has(`${d.file} | ${d.selector}`));
    expect(loose.map((d) => `${key(d)}: ${d.value}`)).toEqual([]);
  });

  it("keeps every named exception in use and explained", () => {
    const used = new Set(slow.map((d) => `${d.file} | ${d.selector}`));
    const stale = DURATION_EXCEPTIONS.filter((e) => !used.has(`${e.file} | ${e.selector}`));
    expect(stale).toEqual([]);
    expect(DURATION_EXCEPTIONS.filter((e) => e.reason.trim() === "")).toEqual([]);
  });
});
