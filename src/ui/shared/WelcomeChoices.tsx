import { useCallback, useMemo } from "react";
import type { WelcomeChoice } from "../../state";
import type { ScanScreenDeps } from "./scan-screen-controller";
import { ScanList } from "./ScanList";
import type { ScanItemView } from "./ScanList";
import { sourceLabel } from "./source-label";
import { SwitchScreenFrame } from "./SwitchScreenFrame";
import { useReducedMotion } from "./useReducedMotion";
import { useScanScreen } from "./useScanScreen";
import "./welcome-choices.css";

export const WELCOME_CHOICES_TITLE = "Choose how to begin";

const ITEMS: readonly ScanItemView[] = [
  {
    id: "start",
    label: "Start talking",
    kind: "card",
    description: "Go to Compose and start writing.",
  },
  {
    id: "learn",
    label: "Learn Morse first",
    kind: "card",
    description: "A one-minute guide to your first letters.",
  },
  { id: "back", label: "Back", kind: "back" },
];

const ZONES = { dot: "Next", dash: "Choose", menu: "Back" } as const;
const KEY_HINT = "Tap next · Hold choose · Long hold back";

interface WelcomeChoicesProps {
  /** Must be stable between renders. The App shell builds it once. */
  readonly deps: ScanScreenDeps;
  readonly onChoose: (choice: WelcomeChoice) => void;
  /** Back, or a long hold: the Welcome screen again. */
  readonly onBack: () => void;
}

/**
 * Welcome_Choices: after the first press on the Welcome screen, two large cards, Start talking
 * and Learn Morse first, each with one line saying what happens next, then Back.
 *
 * Switch path (one-switch.md): tap moves between the cards and Back and wraps; hold chooses;
 * long hold, or Back, returns to the Welcome screen.
 *
 * Scan order: Start talking (highlighted first), Learn Morse first, Back. It is the only focus
 * order; the Brass_Key has no scan position. Nothing here moves on a timer.
 */
export function WelcomeChoices({ deps, onChoose, onBack }: WelcomeChoicesProps) {
  const options = useMemo(() => ({ title: WELCOME_CHOICES_TITLE, items: ITEMS }), []);
  const choose = useCallback(
    (item: ScanItemView) => onChoose(item.id === "learn" ? "learn" : "start"),
    [onChoose],
  );
  const snapshot = useScanScreen(deps, options, { onChoose: choose, onBack });
  const reducedMotion = useReducedMotion();

  return (
    <SwitchScreenFrame
      testId="welcome-choices"
      screenName="Welcome"
      title={WELCOME_CHOICES_TITLE}
      titleId="welcome-choices-title"
      eyebrow={`Using: ${sourceLabel(snapshot.activeSource)}`}
      activeSource={snapshot.activeSource}
      timing={snapshot.timing}
      now={snapshot.now}
      pressStartedAt={snapshot.pressStartedAt}
      reducedMotion={reducedMotion}
      zoneNames={ZONES}
      keyHint={KEY_HINT}
      announcement={snapshot.announcement}
    >
      <div className="welcome-choices">
        <ScanList
          titleId="welcome-choices-title"
          items={snapshot.items}
          index={snapshot.index}
          reducedMotion={reducedMotion}
        />
      </div>
    </SwitchScreenFrame>
  );
}
