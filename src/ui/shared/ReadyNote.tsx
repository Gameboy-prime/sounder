import "./ready-note.css";

interface ReadyNoteProps {
  readonly visible: boolean;
}

/**
 * The "Ready offline" confirmation, shown once after the service worker has cached the app.
 *
 * Switch path: none. It is information only: no scan position, not focusable, no handler,
 * `pointer-events: none`. It never takes focus or the switch; the operator's next press works
 * as normal and its release hides the note (the App decides when, from the PWA status). No
 * timer hides it. The text is announced once through the App's separate polite live region,
 * so this element has no role and no live attribute.
 */
export function ReadyNote({ visible }: ReadyNoteProps) {
  if (!visible) return null;
  return (
    <p className="ready-note" data-testid="ready-note">
      Ready offline
    </p>
  );
}
