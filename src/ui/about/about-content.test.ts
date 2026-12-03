// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { APP_LICENCE, APP_VERSION, CREDITS } from "./about-content";

const ROOT = join(import.meta.dirname, "..", "..", "..");
const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as {
  version: string;
  license: string;
};
const notice = readFileSync(join(ROOT, "NOTICE.md"), "utf8");

describe("About content", () => {
  it("shows the version and licence from package.json", () => {
    expect(APP_VERSION).toBe(pkg.version);
    expect(APP_LICENCE).toBe(pkg.license);
  });

  it("credits every font and data file listed in NOTICE.md", () => {
    const headings = [...notice.matchAll(/^### (.+?)(?: \(`.*`\))?$/gm)]
      .map((match) => match[1] ?? "")
      .filter((heading) => heading !== "Written for this repository");
    expect(CREDITS.map((credit) => credit.name)).toEqual(headings);
  });
});
