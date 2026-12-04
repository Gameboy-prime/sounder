import "./live-region.css";
import type { LiveAnnouncement } from "./announce";

interface LiveRegionProps {
  readonly announcement: LiveAnnouncement | null;
  /** Names a screen's second region apart from its main one. Default: the main region's. */
  readonly testId?: string;
}

/**
 * A polite live region for screen-reader users and partners. The region itself stays in the
 * page; its content is keyed by the announcement id, so each announcement is a new node and a
 * repeated text (for example "Already first.") is read again.
 *
 * Switch path: none. It is information only and has no scan position.
 */
export function LiveRegion({ announcement, testId = "live-region" }: LiveRegionProps) {
  return (
    <p className="sr-only live-region" aria-live="polite" data-testid={testId}>
      {announcement && announcement.text !== "" ? (
        <span key={announcement.id}>{announcement.text}</span>
      ) : null}
    </p>
  );
}
