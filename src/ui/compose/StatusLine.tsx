import type { LiveAnnouncement } from "../shared/announce";
import type { HoldZone } from "../shared/hold-meter";

interface StatusLineProps {
  readonly announcement: LiveAnnouncement;
  /** The zone of the press in progress, or null while the switch is up. */
  readonly holdZone?: HoldZone | null;
  /** A persistent notice ("Learned words cleared") shown until the next press. */
  readonly notice?: string | null;
}

const ZONE_NAME: Readonly<Record<HoldZone, string>> = { dot: "Dot", dash: "Dash", menu: "Menu" };

/**
 * Says in words what just happened: a letter, a spoken message, a menu change. While the
 * switch is down it names the zone of the press ("Dash"). One calm line in the body font.
 *
 * It is a polite live region and the visible equivalent of every sound cue. The
 * announcement stays in the live region while the zone name is shown, so screen readers
 * hear what happened, not every zone change. Nothing here disappears on a timer.
 *
 * Switch path: none. The status is information only and has no scan target.
 */
export function StatusLine({ announcement, holdZone = null, notice = null }: StatusLineProps) {
  return (
    <p
      className={`status${holdZone ? " status--zone" : ""}`}
      role="status"
      aria-live="polite"
      aria-atomic="true"
      data-testid="status"
    >
      <span className="status__text" key={announcement.id}>
        {notice ?? (announcement.text || "Ready")}
      </span>
      {holdZone ? (
        <span className="status__zone" aria-hidden="true" data-testid="status-zone">
          {ZONE_NAME[holdZone]}
        </span>
      ) : null}
    </p>
  );
}
