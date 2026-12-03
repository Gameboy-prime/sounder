import type { LogEntry } from "../../compose";
import { formatClockTime } from "./clock-time";

interface ConversationLogProps {
  readonly log: readonly LogEntry[];
  /** When speech is unavailable, the latest entry is shown in large type. */
  readonly speechUnavailable: boolean;
  /** When the word list could not load, a persistent note says so. */
  readonly wordListUnavailable?: boolean;
}

const VISIBLE_ENTRIES = 3;

/**
 * What has been said, as a short conversation: the three newest messages, oldest at the
 * top and the newest at the bottom, nearest the message line. Older entries are smaller
 * and in the muted colour (not faded by opacity, so they keep their contrast). Each has
 * the time it was spoken. Entries wrap and are never truncated.
 *
 * Switch path: none. The log is information only and has no scan target.
 */
export function ConversationLog({
  log,
  speechUnavailable,
  wordListUnavailable = false,
}: ConversationLogProps) {
  const recent = log.slice(-VISIBLE_ENTRIES);
  return (
    <section aria-label="Conversation log" className="log" data-testid="log">
      {recent.length === 0 ? (
        <p className="log__empty">Messages you speak appear here.</p>
      ) : (
        <ol className="log__list">
          {recent.map((entry, i) => {
            const isLatest = i === recent.length - 1;
            const classes = [
              "log__entry",
              isLatest
                ? "log__entry--latest"
                : i === 0 && recent.length === VISIBLE_ENTRIES
                  ? "log__entry--oldest"
                  : "log__entry--older",
              speechUnavailable && isLatest ? "log__entry--large" : "",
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
          This device has no speaking voice, so messages are shown but not spoken.
        </p>
      ) : null}
      {wordListUnavailable ? (
        <p className="log__note" data-testid="word-list-unavailable">
          Word suggestions are not available on this device
        </p>
      ) : null}
    </section>
  );
}
