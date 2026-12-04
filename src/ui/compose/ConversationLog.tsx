import type { LogEntry } from "../../compose";
import { useLayoutEffect, useRef } from "react";
import { useFittedStep } from "../shared/useFittedStep";
import { formatClockTime } from "./clock-time";
import { newestEntryOnOneLine } from "./fit-checks";

interface ConversationLogProps {
  readonly log: readonly LogEntry[];
  /** When speech is unavailable, the latest entry is shown in large type. */
  readonly speechUnavailable: boolean;
  /** When the word list could not load, a persistent note says so. */
  readonly wordListUnavailable?: boolean;
  /**
   * How many of the newest messages to render: three on a phone, where there is room for
   * about that many, and more on a laptop, where the log fills the column and scrolls inside
   * its own box.
   */
  readonly maxEntries?: number;
}

const PHONE_ENTRIES = 3;

/**
 * What has been said, as a short conversation: the newest messages, oldest at the top and the
 * newest at the bottom, nearest the message line. Older entries are smaller and in the muted
 * colour (not faded by opacity, so they keep their contrast). Each has the time it was spoken.
 * Entries wrap and are never truncated. The program keeps the newest entry in view; when the
 * log is longer than its box it scrolls inside the box and never moves the page.
 *
 * Switch path: none. The log is information only and has no scan target. When it shows more
 * than a phone's three entries it is one tab stop, so a helper with a keyboard can scroll it.
 */
export function ConversationLog({
  log,
  speechUnavailable,
  wordListUnavailable = false,
  maxEntries = PHONE_ENTRIES,
}: ConversationLogProps) {
  const recent = log.slice(-maxEntries);
  const boxRef = useRef<HTMLElement>(null);

  // A newest entry that would wrap steps down one size, so it never takes the tree's height.
  useFittedStep(boxRef, newestEntryOnOneLine, recent.at(-1)?.text ?? "");

  // Keep the newest entry in view when a message is added or the box is resized by the layout.
  useLayoutEffect(() => {
    const box = boxRef.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [log.length]);

  return (
    <section
      aria-label="Conversation log"
      className="log"
      data-testid="log"
      ref={boxRef}
      tabIndex={maxEntries > PHONE_ENTRIES ? 0 : undefined}
    >
      {recent.length === 0 ? (
        <p className="log__empty">Choose Speak to add a message here.</p>
      ) : (
        <ol className="log__list">
          {recent.map((entry, i) => {
            const fromNewest = recent.length - 1 - i;
            const classes = [
              "log__entry",
              fromNewest === 0
                ? "log__entry--latest"
                : fromNewest === 1
                  ? "log__entry--older"
                  : "log__entry--oldest",
              speechUnavailable && fromNewest === 0 ? "log__entry--large" : "",
            ]
              .filter(Boolean)
              .join(" ");
            return (
              <li key={log.length - recent.length + i} className="log__row">
                <span className={classes} data-testid="log-entry">
                  {entry.text}
                </span>
                <time
                  className="log__time"
                  data-testid="log-time"
                  dateTime={new Date(entry.spokenAt).toISOString()}
                >
                  {formatClockTime(entry.spokenAt)}
                </time>
              </li>
            );
          })}
        </ol>
      )}
      {speechUnavailable ? (
        <p className="log__note" data-testid="speech-unavailable">
          This device has no speaking voice, so messages are shown but not spoken. Add a voice in
          the device settings.
        </p>
      ) : null}
      {wordListUnavailable ? (
        <p className="log__note" data-testid="word-list-unavailable">
          Word suggestions are not available on this device. Use shorthand, or reload to try again.
        </p>
      ) : null}
    </section>
  );
}
