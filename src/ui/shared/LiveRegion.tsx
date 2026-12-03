import "./live-region.css";

/** One announcement. A new `id` makes a repeated text be announced again. */
export interface LiveAnnouncement {
  readonly id: number;
  readonly text: string;
}

interface LiveRegionProps {
  readonly announcement: LiveAnnouncement | null;
}

/**
 * A polite live region for screen-reader users and partners. The region itself stays in the
 * page; its content is keyed by the announcement id, so each announcement is a new node and a
 * repeated text (for example "Already first.") is read again.
 *
 * Switch path: none. It is information only and has no scan position.
 */
export function LiveRegion({ announcement }: LiveRegionProps) {
  return (
    <p className="sr-only live-region" aria-live="polite" data-testid="live-region">
      {announcement && announcement.text !== "" ? (
        <span key={announcement.id}>{announcement.text}</span>
      ) : null}
    </p>
  );
}
