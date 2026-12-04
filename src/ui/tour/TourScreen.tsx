import { keyHint } from "../shared/key-hint";
import { pressWords } from "../shared/keyboard-detection";
import { SceneView } from "../shared/SceneView";
import { SwitchScreenFrame } from "../shared/SwitchScreenFrame";
import { useReducedMotion } from "../shared/useReducedMotion";
import { usePressControl } from "../shared/usePressControl";
import { ILLUSTRATIONS } from "./illustrations";
import { TOUR_CARD_COUNT, tourCard } from "./tour-cards";
import { TOUR_TITLE } from "./tour-controller";
import type { TourControllerDeps } from "./tour-controller";
import type { TourExit, TourMode } from "./tour-nav";
import { TourProgress } from "./TourProgress";
import { useTourController } from "./useTourController";
import "./tour.css";

const ZONES = { dot: "Next", dash: "Skip", menu: "Back" } as const;
const KEY_HINT = keyHint(ZONES);

interface TourScreenProps {
  /** Must be stable between renders. The App shell builds it once. */
  readonly deps: TourControllerDeps;
  readonly mode: TourMode;
  /** The card to open on. Must be stable for one visit. */
  readonly card: number;
  /** Must be stable between renders. */
  readonly onExit: (exit: TourExit) => void;
}

/**
 * How Sounder works: four cards, one at a time, each with a headline, one or two short lines
 * and a small picture made of the real components. A newcomer reads it once; a returning
 * operator replays it from "How it works" in the More list.
 *
 * Switch path (one-switch.md): tap shows the next card, hold skips to what comes next (the
 * Welcome choices on a new device, Compose in a replay), long hold goes back one card (from
 * the first card, to Welcome, or to Compose in a replay). Nothing advances on a timer.
 *
 * Scan order: none. There is no list; the brass key is the switch. The progress marks, the
 * card and its picture are information only.
 *
 * On a laptop the card, with its picture under the words, fills the left column.
 */
export function TourScreen({ deps, mode, card, onExit }: TourScreenProps) {
  const snapshot = useTourController(deps, mode, card, onExit);
  const reducedMotion = useReducedMotion();
  const press = pressWords(usePressControl(snapshot.activeSource));
  const content = tourCard(snapshot.card, press);
  const illustration = ILLUSTRATIONS[snapshot.card];
  if (!content || !illustration) return null;

  return (
    <SwitchScreenFrame
      testId="tour"
      screenName={TOUR_TITLE}
      title={TOUR_TITLE}
      titleId="tour-title"
      activeSource={snapshot.activeSource}
      timing={snapshot.timing}
      now={snapshot.now}
      pressStartedAt={snapshot.pressStartedAt}
      reducedMotion={reducedMotion}
      zoneNames={ZONES}
      keyHint={KEY_HINT}
      announcement={snapshot.announcement}
      statusText={`Card ${snapshot.card + 1} of ${TOUR_CARD_COUNT}`}
      headingAside={<TourProgress card={snapshot.card} />}
      dataView={`card-${snapshot.card + 1}`}
    >
      <section className="tour-card" aria-labelledby="tour-card-headline" data-testid="tour-card">
        <h3 id="tour-card-headline" className="tour-card__headline">
          {content.headline}
        </h3>
        {content.lines.map((line) => (
          <p key={line} className="tour-card__line">
            {line}
          </p>
        ))}
        <div className="tour-card__picture" data-testid="tour-illustration">
          <SceneView
            key={snapshot.card}
            frame={snapshot.frame}
            parts={illustration.parts}
            label={illustration.label}
            reducedMotion={reducedMotion}
          />
        </div>
      </section>
    </SwitchScreenFrame>
  );
}
