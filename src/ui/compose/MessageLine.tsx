import { useLayoutEffect, useRef } from "react";
import { firstLetterPrompt } from "../shared/keyboard-detection";
import { useFittedStep } from "../shared/useFittedStep";
import { usePressControl } from "../shared/usePressControl";
import { messageFits } from "./fit-checks";

interface MessageLineProps {
  readonly message: string;
  /** What an empty message says. Default: how to key the first letter, for the device in use. */
  readonly emptyText?: string;
}

/**
 * The message in large type, with a slow brass caret after the last character. An empty
 * message teaches how to make the first letter. The box has a fixed size. A message that does
 * not fit steps down one size (`data-fit="medium"`) before anything is clipped. Past that the
 * newest lines stay in view (at least the caret line and the line before it) and the oldest
 * are clipped, so a long message never scrolls the page.
 *
 * Switch path: none. The message is information only and has no scan target.
 */
export function MessageLine({ message, emptyText }: MessageLineProps) {
  const boxRef = useRef<HTMLElement>(null);
  const control = usePressControl(null);
  const emptyLine = emptyText ?? firstLetterPrompt(control);

  // First step the text down one size, so a longer message still shows whole.
  useFittedStep(boxRef, messageFits, message);

  // Keep the newest lines (and the caret) in view when the text outgrows the box.
  useLayoutEffect(() => {
    const box = boxRef.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [message]);

  return (
    <section aria-label="Message" className="message" data-testid="message" ref={boxRef}>
      {message === "" ? (
        <p className="message__prompt" data-testid="message-prompt">
          {emptyLine}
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
