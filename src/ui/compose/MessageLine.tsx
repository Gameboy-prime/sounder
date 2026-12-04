import { useLayoutEffect, useRef } from "react";

interface MessageLineProps {
  readonly message: string;
  /** What an empty message says. Default: how to key the first letter. */
  readonly emptyText?: string;
}

/**
 * The message in large type, with a slow brass caret after the last character. An empty
 * message teaches how to make the first letter. The box has a fixed size and clips what
 * does not fit: text starts at the top, and once it is longer than the box the newest
 * lines stay in view and the oldest are clipped, so a long message never scrolls the page.
 *
 * Switch path: none. The message is information only and has no scan target.
 */
export function MessageLine({ message, emptyText = "Tap the key for E" }: MessageLineProps) {
  const boxRef = useRef<HTMLElement>(null);

  // Keep the newest lines (and the caret) in view when the text outgrows the box.
  useLayoutEffect(() => {
    const box = boxRef.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [message]);

  return (
    <section aria-label="Message" className="message" data-testid="message" ref={boxRef}>
      {message === "" ? (
        <p className="message__prompt" data-testid="message-prompt">
          {emptyText}
          <span className="message__caret" aria-hidden="true" />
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
