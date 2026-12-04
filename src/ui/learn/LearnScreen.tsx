import { keyHint } from "../shared/key-hint";
import { ScanList } from "../shared/ScanList";
import type { ScanItemView } from "../shared/ScanList";
import { SwitchScreenFrame } from "../shared/SwitchScreenFrame";
import { useReducedMotion } from "../shared/useReducedMotion";
import { KeyingPanel } from "./KeyingPanel";
import type { LearnControllerDeps, LearnOpening } from "./learn-controller-types";
import type { LessonCard } from "./learn-views";
import { Stamp } from "./Stamp";
import { useLearnController } from "./useLearnController";
import "./learn.css";

interface LearnScreenProps {
  /** Must be stable between renders. The App shell builds it once. */
  readonly deps: LearnControllerDeps;
  /** Must be stable for one visit: the lesson list, or the Guide opened from welcome choices. */
  readonly opening: LearnOpening;
  readonly onLeave: () => void;
  readonly onAlarm: () => void;
}

const LIST_ZONES = { dot: "Next", dash: "Choose", menu: "Back" } as const;
const KEYING_ZONES = { dot: "Dot", dash: "Dash", menu: "Back" } as const;
const LIST_HINT = keyHint(LIST_ZONES);
const KEYING_HINT = keyHint(KEYING_ZONES);
const CANNOT_SAVE =
  "Progress cannot be saved on this device. Allow site data in your browser to keep it.";

const renderStamp = (item: ScanItemView) => ((item as LessonCard).stamped ? <Stamp /> : null);

/**
 * The Learn screen: a telegraph school. The lesson list of cards (First minute, six lessons,
 * Back), the guided first minute, and each Lesson, which asks for its letters and two practice
 * words on the same keyer as Compose.
 *
 * Switch path (one-switch.md):
 *   - Reach: in Compose, long hold opens the menu; tap to More, hold; tap to Learn, hold. Or
 *     choose "Learn Morse first" on welcome choices, which opens the Guide.
 *   - lesson list and the end of the Guide: tap next (wraps), hold choose, long hold back.
 *   - Guide and Lessons: tap is a dot, hold is a dash, long hold goes back to where the Guide was
 *     opened from, or to the lesson list from a Lesson with its place saved.
 *   - Leave: Back, or a long hold, on the lesson list returns to Compose.
 *
 * Scan order: the one list, top to bottom, is the only focus order; the Guide and Lessons have
 * no list. The brass key has no scan position. Nothing here moves on a timer and nothing scores.
 */
export function LearnScreen({ deps, opening, onLeave, onAlarm }: LearnScreenProps) {
  const snapshot = useLearnController(deps, opening, { onLeave, onAlarm });
  const reducedMotion = useReducedMotion();
  const keying = snapshot.keying !== null;

  return (
    <SwitchScreenFrame
      testId="learn"
      screenName="Learn"
      title={snapshot.title}
      titleId="learn-title"
      context={keying ? "Learn" : null}
      activeSource={snapshot.activeSource}
      timing={snapshot.timing}
      now={snapshot.now}
      pressStartedAt={snapshot.pressStartedAt}
      reducedMotion={reducedMotion}
      zoneNames={keying ? KEYING_ZONES : LIST_ZONES}
      keyHint={keying ? KEYING_HINT : LIST_HINT}
      announcement={snapshot.announcement}
      notices={
        snapshot.kind === "list" && snapshot.persistence === "memory-only" ? [CANNOT_SAVE] : []
      }
      dataView={snapshot.kind}
    >
      {snapshot.keying ? (
        <KeyingPanel keying={snapshot.keying} sequence={snapshot.sequence} />
      ) : (
        <div className="lesson-list">
          <ScanList
            titleId="learn-title"
            items={snapshot.items}
            index={snapshot.index}
            reducedMotion={reducedMotion}
            renderExtra={renderStamp}
          />
        </div>
      )}
    </SwitchScreenFrame>
  );
}
