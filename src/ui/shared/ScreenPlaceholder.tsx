import { switchTargetProps } from "../../input";
import "./screen-placeholder.css";

interface ScreenPlaceholderProps {
  /** The screen's name, for example "Learn". */
  readonly title: string;
}

/** What the placeholder says about the switch. Shown on screen, not only to screen readers. */
export const PLACEHOLDER_NOT_READY = "This screen is not ready yet.";
export const PLACEHOLDER_SWITCH_PATH = "Press the switch to go to Compose.";

/**
 * A stand-in for a screen that is not built yet (Learn, Settings, About; design D5).
 *
 * Switch path (one-switch.md), the same as Welcome's:
 *   - Reach: nothing in the app navigates here yet. The App shows it only for these screen values.
 *   - Move and act: there are no items to move through.
 *   - Leave: any tap, hold or long hold goes to Compose. The App shell listens for the press,
 *     so this component only renders. The press that leaves is not keyed in Compose.
 *
 * Scan order: one focus target, the full-viewport surface, which is also the pointer switch
 * target, so nobody has to aim. The title and the two lines are information only.
 *
 * Feedback: the surface brightens while pressed, and the press changes the screen at once.
 * Nothing here moves or disappears on a timer.
 */
export function ScreenPlaceholder({ title }: ScreenPlaceholderProps) {
  return (
    <main className="screen-placeholder" aria-labelledby="screen-placeholder-title" data-testid="screen-placeholder">
      <div className="screen-placeholder__content">
        <h1 id="screen-placeholder-title" className="screen-placeholder__title">
          {title}
        </h1>
        <p className="screen-placeholder__line">{PLACEHOLDER_NOT_READY}</p>
        <p className="screen-placeholder__line">{PLACEHOLDER_SWITCH_PATH}</p>
      </div>
      <div
        {...switchTargetProps()}
        className="screen-placeholder__target"
        role="button"
        tabIndex={0}
        aria-label={`Go to Compose. ${PLACEHOLDER_SWITCH_PATH}`}
      />
    </main>
  );
}
