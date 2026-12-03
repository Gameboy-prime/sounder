interface MessageLineProps {
  readonly message: string;
}

/** The message in large type. An empty message teaches how to make the first letter. */
export function MessageLine({ message }: MessageLineProps) {
  return (
    <section aria-label="Message" className="message" data-testid="message">
      {message === "" ? (
        <p className="message__prompt" data-testid="message-prompt">
          Tap the key for E
        </p>
      ) : (
        <p className="message__text" data-testid="message-text">
          {message}
          <span className="message__caret" aria-hidden="true" />
        </p>
      )}
    </section>
  );
}
