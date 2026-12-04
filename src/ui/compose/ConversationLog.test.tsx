import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { LogEntry } from "../../compose";
import { ConversationLog } from "./ConversationLog";
import { formatClockTime } from "./clock-time";

afterEach(cleanup);

const at = (h: number, m: number) => new Date(2026, 11, 3, h, m).getTime();
const entry = (text: string, spokenAt: number): LogEntry => ({
  text,
  timestamp: spokenAt,
  spokenAt,
});

describe("ConversationLog", () => {
  it("says what it is for when empty", () => {
    render(<ConversationLog log={[]} speechUnavailable={false} />);
    expect(screen.getByText("Choose Speak to add a message here.")).toBeTruthy();
    expect(screen.queryAllByTestId("log-entry")).toHaveLength(0);
  });

  it("shows the three newest messages, oldest at the top and newest last", () => {
    const log = [
      entry("one", at(9, 1)),
      entry("two", at(9, 2)),
      entry("three", at(9, 3)),
      entry("four", at(9, 4)),
    ];
    render(<ConversationLog log={log} speechUnavailable={false} />);
    expect(screen.getAllByTestId("log-entry").map((n) => n.textContent)).toEqual([
      "two",
      "three",
      "four",
    ]);
  });

  it("makes older entries smaller and muted, and the newest the largest", () => {
    const log = [entry("one", at(9, 1)), entry("two", at(9, 2)), entry("three", at(9, 3))];
    render(<ConversationLog log={log} speechUnavailable={false} />);
    const [oldest, older, latest] = screen.getAllByTestId("log-entry");
    expect(oldest?.className).toContain("log__entry--oldest");
    expect(older?.className).toContain("log__entry--older");
    expect(latest?.className).toContain("log__entry--latest");
  });

  it("shows the time each message was spoken", () => {
    render(
      <ConversationLog
        log={[entry("hello", at(7, 5)), entry("bye", at(23, 59))]}
        speechUnavailable={false}
      />,
    );
    expect(screen.getAllByTestId("log-time").map((n) => n.textContent)).toEqual([
      formatClockTime(at(7, 5)),
      "23:59",
    ]);
    expect(screen.getAllByTestId("log-time")[0]?.textContent).toBe("07:05");
  });

  it("wraps a long message in full with nothing truncated", () => {
    const text = "word ".repeat(60).trim();
    render(<ConversationLog log={[entry(text, at(9, 0))]} speechUnavailable={false} />);
    expect(screen.getByTestId("log-entry").textContent).toBe(text);
  });

  it("explains missing speech and enlarges the latest entry", () => {
    render(<ConversationLog log={[entry("hi", at(9, 0))]} speechUnavailable />);
    expect(screen.getByTestId("speech-unavailable").textContent).toMatch(/no speaking voice/);
    expect(screen.getByTestId("log-entry").className).toContain("log__entry--large");
  });

  it("keeps its accessible name", () => {
    render(<ConversationLog log={[]} speechUnavailable={false} />);
    expect(screen.getByRole("region", { name: "Conversation log" })).toBeTruthy();
  });

  describe("on a laptop, where the log fills the column", () => {
    const log = Array.from({ length: 8 }, (_, i) => entry(`message ${i + 1}`, at(9, i)));

    it("shows more than three messages, the newest last, and steps older ones down", () => {
      render(<ConversationLog log={log} speechUnavailable={false} maxEntries={12} />);
      const entries = screen.getAllByTestId("log-entry");
      expect(entries.map((item) => item.textContent)).toEqual(log.map((item) => item.text));
      expect(entries[7]?.className).toContain("log__entry--latest");
      expect(entries[6]?.className).toContain("log__entry--older");
      for (const older of entries.slice(0, 6))
        expect(older.className).toContain("log__entry--oldest");
    });

    it("keeps the newest message in view by scrolling its own box to the bottom when one is added", () => {
      const { rerender } = render(
        <ConversationLog log={log.slice(0, 7)} speechUnavailable={false} maxEntries={12} />,
      );
      const box = screen.getByTestId("log");
      Object.defineProperty(box, "scrollHeight", { configurable: true, value: 640 });
      box.scrollTop = 0;
      rerender(<ConversationLog log={log} speechUnavailable={false} maxEntries={12} />);
      expect(box.scrollTop).toBe(640);
    });

    it("is one tab stop, so a helper with a keyboard can scroll it; the phone log is not", () => {
      const { rerender } = render(
        <ConversationLog log={log} speechUnavailable={false} maxEntries={12} />,
      );
      expect(screen.getByTestId("log").getAttribute("tabindex")).toBe("0");
      rerender(<ConversationLog log={log} speechUnavailable={false} />);
      expect(screen.getByTestId("log").hasAttribute("tabindex")).toBe(false);
    });
  });

  it("says plainly when word suggestions are not available, and not otherwise", () => {
    const { rerender } = render(<ConversationLog log={[]} speechUnavailable={false} />);
    expect(screen.queryByTestId("word-list-unavailable")).toBeNull();
    rerender(<ConversationLog log={[]} speechUnavailable={false} wordListUnavailable />);
    expect(screen.getByTestId("word-list-unavailable").textContent).toBe(
      "Word suggestions are not available on this device. Use shorthand, or reload to try again.",
    );
  });
});
