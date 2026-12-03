import type { Announcement } from "./compose-controller";

interface StatusLineProps {
  readonly announcement: Announcement;
}

/**
 * Says in words what just happened: a letter, a spoken message, a menu change. It is a
 * polite live region and also the visible equivalent of every sound cue. It stays until
 * something replaces it; nothing here disappears on a timer.
 */
export function StatusLine({ announcement }: StatusLineProps) {
  return (
    <p className="status" role="status" aria-live="polite" aria-atomic="true" data-testid="status">
      <span key={announcement.id}>{announcement.text || "Ready"}</span>
    </p>
  );
}
