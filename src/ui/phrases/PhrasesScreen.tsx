import { BrassKey } from "../shared/BrassKey";
import { Header } from "../shared/Header";
import { HoldMeter } from "../shared/HoldMeter";
import { LiveRegion } from "../shared/LiveRegion";
import { ScanList } from "../shared/ScanList";
import { StrayKeyLiveRegion } from "../shared/StrayKeyLiveRegion";
import { useReducedMotion } from "../shared/useReducedMotion";
import { useStrayKeyNotice } from "../shared/usePressControl";
import type { PhrasesControllerDeps } from "./phrases-controller";
import {
  EMPTY_LIST_TEXT,
  MEMORY_ONLY_TEXT,
  PHRASES_KEY_HINT,
  PHRASES_ZONE_NAMES,
  SPEECH_UNAVAILABLE_TEXT,
} from "./phrases-text";
import { usePhrasesController } from "./usePhrasesController";
import "../compose/compose.css";
import "../shared/desktop-layout.css";
import "../shared/switch-screen.css";
import "./phrases.css";

interface PhrasesScreenProps {
  /** Must be stable between renders. The App shell builds it once. */
  readonly deps: PhrasesControllerDeps;
  /** Called on a long hold, or Back, in the top-level list. The App shows Compose. */
  readonly onLeave?: () => void;
}

/**
 * The Phrases screen: quick phrases the operator speaks with a few presses, and a switch-only
 * path to edit them.
 *
 * Switch path (one-switch.md):
 *   - Reach: in Compose, long hold opens the action menu, taps move to Phrases, a hold chooses it.
 *   - Move: tap moves the highlight to the next item and wraps after the last.
 *   - Act: hold chooses. A phrase is spoken and stays highlighted; "Add current message" adds the
 *     Compose message; "Edit phrases" opens the edit list (each phrase, Restore defaults, Back).
 *     Choosing a phrase there opens its actions (Move up, Delete, Back). Delete and Restore
 *     defaults each ask first in a confirmation whose first, highlighted item is Cancel.
 *   - Leave: long hold goes back one level from every view, and leaves to Compose from the top
 *     list. Every list ends with Back (or starts with Cancel), which does the same.
 *
 * Scan order: the one scan list, top to bottom; it is the only focus order and exactly one item
 * is highlighted. The brass key is the pointer switch target and has no scan position. The
 * header, title, "Last spoken" line, notices and meter are information only.
 *
 * Nothing here moves or disappears on a timer. Every press gives feedback at once: the key
 * drops and the meter fills (the controller publishes on the down), and the sound plays from the
 * controller. Gestures are classified in the controller; this component only renders.
 */
export function PhrasesScreen({ deps, onLeave }: PhrasesScreenProps) {
  const { snapshot } = usePhrasesController(deps, onLeave);
  const reducedMotion = useReducedMotion();
  const stray = useStrayKeyNotice();
  const { timing, now, pressStartedAt, activeSource } = snapshot;

  return (
    <main
      className={`screen switch-screen phrases${reducedMotion ? " reduced-motion" : ""}`}
      style={{ "--text-scale": snapshot.settings.textScale } as React.CSSProperties}
      data-testid="phrases"
      data-view={snapshot.view.kind}
    >
      <div className="screen__page">
        <div className="screen__col screen__col--left">
          <div className="switch-screen__header">
            <Header activeSource={activeSource} timing={timing} title="Phrases" />
          </div>
          <div className="switch-screen__heading">
            <div className="switch-screen__titles">
              <h2
                id="phrases-list-title"
                className="switch-screen__title"
                data-testid="phrases-title"
              >
                {snapshot.title}
              </h2>
            </div>
          </div>
          {snapshot.empty && (snapshot.view.kind === "list" || snapshot.view.kind === "edit") ? (
            <p className="switch-screen__notice" data-testid="phrases-empty">
              {EMPTY_LIST_TEXT}
            </p>
          ) : null}
          <div className="switch-screen__content">
            <ScanList
              titleId="phrases-list-title"
              items={snapshot.items}
              index={snapshot.view.index}
              reducedMotion={reducedMotion}
            />
          </div>
          {/* Items left out of the scan order say why, for a screen reader. */}
          {snapshot.unavailable.map((note) => (
            <p key={note} className="sr-only" data-testid="phrases-unavailable">
              {note}
            </p>
          ))}
          {snapshot.speechUnavailable ? (
            <p className="switch-screen__notice" data-testid="speech-unavailable">
              {SPEECH_UNAVAILABLE_TEXT}
            </p>
          ) : null}
          {snapshot.persistence === "memory-only" ? (
            <p className="switch-screen__notice" data-testid="memory-only">
              {MEMORY_ONLY_TEXT}
            </p>
          ) : null}
        </div>
        <div className="screen__col screen__col--right">
          {snapshot.lastSaid !== null ? (
            <p className="phrases__last-said" data-testid="last-said">
              <span className="phrases__last-said-label">Last spoken</span>
              <span className="phrases__last-said-text">{snapshot.lastSaid}</span>
            </p>
          ) : null}
          <div className="screen__controls">
            {/* The visible twin of the live region, so every cue (chosen, rejected) has text on screen. */}
            <p className="switch-screen__status" aria-hidden="true" data-testid="phrases-status">
              {stray?.text ?? snapshot.announcement.text}
            </p>
            <div className="meter-row">
              <HoldMeter
                timing={timing}
                pressStartedAt={pressStartedAt}
                now={now}
                reducedMotion={reducedMotion}
                zoneNames={PHRASES_ZONE_NAMES}
              />
            </div>
            <div className="switch-screen__key">
              <BrassKey
                pressed={pressStartedAt !== null}
                activeSource={activeSource}
                hint={PHRASES_KEY_HINT}
              />
            </div>
          </div>
        </div>
      </div>
      <LiveRegion announcement={snapshot.announcement} />
      <StrayKeyLiveRegion />
    </main>
  );
}
