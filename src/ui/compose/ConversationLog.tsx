import type { LogEntry } from "../../compose";

interface ConversationLogProps {
  readonly log: readonly LogEntry[];
  /** When speech is unavailable, the latest entry is shown in large type. */
  readonly speechUnavailable: boolean;
}

const VISIBLE_ENTRIES = 3;

/** What has been said, newest last. Entries wrap and are never truncated. */
export function ConversationLog({ log, speechUnavailable }: ConversationLogProps) {
  const recent = log.slice(-VISIBLE_ENTRIES);
  return (
    <section aria-label="Conversation log" className="log" data-testid="log">
      {recent.length === 0 ? (
        <p className="log__empty">Messages you speak appear here.</p>
      ) : (
        <ol className="log__list">
          {recent.map((entry, i) => {
            const isLast = i === recent.length - 1;
            return (
              <li
                key={log.length - recent.length + i}
                className={`log__entry${speechUnavailable && isLast ? " log__entry--large" : ""}`}
                data-testid="log-entry"
              >
                {entry.text}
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
    </section>
  );
}
