// @vitest-environment node
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(import.meta.dirname, "..");
const STEERING = join(ROOT, ".kiro", "steering");

/** The README and every steering file: the documents a reader trusts to describe what exists. */
function documents(): { name: string; text: string }[] {
  const steering = readdirSync(STEERING)
    .filter((file) => file.endsWith(".md"))
    .map((file) => ({
      name: `.kiro/steering/${file}`,
      text: readFileSync(join(STEERING, file), "utf8"),
    }));
  return [{ name: "README.md", text: readFileSync(join(ROOT, "README.md"), "utf8") }, ...steering];
}

describe("the docs describe only what exists", () => {
  it("has no ghost operator folder", () => {
    expect(existsSync(join(ROOT, "tools", "ghost-operator"))).toBe(false);
  });

  it.each(documents())("$name never mentions the ghost operator", ({ text }) => {
    expect(text).not.toMatch(/ghost[ -]operator/i);
  });

  it("keeps the engine steering attached to the engine, input and compose folders", () => {
    const text = readFileSync(join(STEERING, "morse-engine.md"), "utf8");
    const pattern = /^fileMatchPattern: (.+)$/m.exec(text)?.[1] ?? "";
    expect(pattern).toContain('"src/engine/**"');
    expect(pattern).toContain('"src/input/**"');
    expect(pattern).toContain('"src/compose/**"');
  });
});
