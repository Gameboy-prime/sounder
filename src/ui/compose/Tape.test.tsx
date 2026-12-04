import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { TapeEntry } from "../../compose";
import { Tape } from "./Tape";

afterEach(cleanup);

const el = (element: "dot" | "dash", position: number, timestamp: number): TapeEntry => ({
  kind: "element",
  element,
  position,
  timestamp,
});

describe("Tape", () => {
  it("inks dots and bars and prints the letter beneath", () => {
    const entries: TapeEntry[] = [
      el("dot", 1, 100),
      el("dash", 2, 200),
      { kind: "letter", letter: "A", timestamp: 900 },
    ];
    const { container } = render(<Tape entries={entries} now={1000} reducedMotion={false} />);
    expect(container.querySelectorAll(".mark--dot")).toHaveLength(1);
    expect(container.querySelectorAll(".mark--dash")).toHaveLength(1);
    expect(screen.getByTestId("tape-letter").textContent).toBe("A");
    expect(screen.getAllByTestId("tape-group")).toHaveLength(1);
  });

  it("strikes a rejected sequence through and says so in text", () => {
    const entries: TapeEntry[] = [
      el("dot", 1, 100),
      el("dot", 2, 200),
      { kind: "rejected", sequence: ["dot", "dot"], timestamp: 900 },
    ];
    const { container } = render(<Tape entries={entries} now={1000} reducedMotion={false} />);
    expect(container.querySelector(".marks--struck")).not.toBeNull();
    expect(screen.getByTestId("tape-group").className).toContain("is-rejected");
    expect(container.textContent).toContain("not a letter");
  });

  it("leaves a wider gap where a word space came, and none touching", () => {
    const entries: TapeEntry[] = [
      el("dot", 1, 100),
      { kind: "letter", letter: "E", timestamp: 200 },
      el("dot", 1, 300),
      { kind: "letter", letter: "E", timestamp: 400 },
      { kind: "space", timestamp: 500 },
      el("dot", 1, 600),
      { kind: "letter", letter: "E", timestamp: 700 },
    ];
    render(<Tape entries={entries} now={800} reducedMotion={false} />);
    const boxes = screen.getAllByTestId("tape-group").map((group) => {
      const left = Number(/\+ (-?[\d.]+)px/.exec(group.style.left)?.[1]);
      return { left, right: left + Number.parseFloat(group.style.width) };
    });
    const [first, second, third] = boxes;
    const letterGap = (second?.left ?? 0) - (first?.right ?? 0);
    const wordGap = (third?.left ?? 0) - (second?.right ?? 0);
    expect(letterGap).toBeGreaterThan(0);
    expect(wordGap).toBeGreaterThan(letterGap);
  });

  it("starts a new group at position 1", () => {
    const entries: TapeEntry[] = [
      el("dot", 1, 100),
      { kind: "letter", letter: "E", timestamp: 500 },
      el("dash", 1, 600),
      { kind: "letter", letter: "T", timestamp: 1000 },
    ];
    render(<Tape entries={entries} now={1100} reducedMotion={false} />);
    expect(screen.getAllByTestId("tape-letter").map((n) => n.textContent)).toEqual(["E", "T"]);
  });

  it("shows only the last 8 seconds", () => {
    const entries: TapeEntry[] = [
      el("dot", 1, 0),
      { kind: "letter", letter: "E", timestamp: 100 },
      el("dash", 1, 20_000),
      { kind: "letter", letter: "T", timestamp: 20_100 },
    ];
    render(<Tape entries={entries} now={21_000} reducedMotion={false} />);
    expect(screen.getAllByTestId("tape-letter").map((n) => n.textContent)).toEqual(["T"]);
  });

  it("steps instead of gliding under reduced motion", () => {
    const { container, rerender } = render(<Tape entries={[]} now={0} reducedMotion={false} />);
    expect(container.querySelector(".tape--steps")).toBeNull();
    rerender(<Tape entries={[]} now={0} reducedMotion />);
    expect(container.querySelector(".tape--steps")).not.toBeNull();
  });

  it("says what it is for when empty", () => {
    render(<Tape entries={[]} now={0} reducedMotion={false} />);
    expect(screen.getByText("The tape shows what you key.")).toBeTruthy();
  });

  it("has a fixed print head, and fades older marks at the left edge", () => {
    const { container } = render(<Tape entries={[]} now={0} reducedMotion={false} />);
    const head = screen.getByTestId("tape-head");
    expect(head.getAttribute("aria-hidden")).toBe("true");
    expect(container.querySelector(".tape")?.contains(head)).toBe(true);
    const css = readFileSync(join(process.cwd(), "src/ui/compose/compose.css"), "utf8");
    expect(/\.tape \{([^}]*)\}/.exec(css)?.[1]).toContain("--tape-head: 70%");
    expect(/\.tape__head \{([^}]*)\}/.exec(css)?.[1]).toContain("left: var(--tape-head)");
    expect(/\.tape__strip \{([^}]*)\}/.exec(css)?.[1]).toContain("mask-image");
  });

  it("strikes a rejected group in the alarm colour in the stylesheet, and marks it in text", () => {
    const entries: TapeEntry[] = [
      el("dot", 1, 100),
      { kind: "rejected", sequence: ["dot"], timestamp: 900 },
    ];
    render(<Tape entries={entries} now={1000} reducedMotion={false} />);
    expect(screen.getByTestId("tape-letter").textContent).toContain("?");
    const css = readFileSync(join(process.cwd(), "src/ui/compose/compose.css"), "utf8");
    expect(css).toMatch(/\.is-rejected \.marks--struck::after \{[^}]*var\(--color-alarm\)/);
  });

  it("does not glide in under reduced motion", () => {
    const entries: TapeEntry[] = [el("dot", 1, 100)];
    const { container } = render(<Tape entries={entries} now={200} reducedMotion />);
    expect(container.querySelector(".tape--steps")).not.toBeNull();
    const css = readFileSync(join(process.cwd(), "src/ui/compose/compose.css"), "utf8");
    expect(css).toMatch(/\.tape--steps \.tape__group \{\s*animation: none/);
  });

  it("announces decoded letters through the status line, not the tape", () => {
    const { container } = render(<Tape entries={[]} now={0} reducedMotion={false} />);
    expect(container.querySelector("[aria-live]")).toBeNull();
  });
});
