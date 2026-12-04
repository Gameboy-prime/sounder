import { useCallback, useMemo } from "react";
import type { WelcomeChoice } from "../../state";
import { keyHint } from "./key-hint";
import type { ScanScreenDeps } from "./scan-screen-controller";
import { ScanList } from "./ScanList";
import type { ScanItemView } from "./ScanList";
import { sourceLabel } from "./source-label";
import { SwitchScreenFrame } from "./SwitchScreenFrame";
import { useReducedMotion } from "./useReducedMotion";
import { useScanScreen } from "./useScanScreen";
import { UI_WORDS } from "./ui-words";
import "./welcome-choices.css";

const WELCOME_CHOICES_TITLE = "Choose how to begin";

/** What a hold on a card asks the App to do: the two stored choices, or the tour again. */
export type WelcomeOutcome = WelcomeChoice | "tour";

const ITEMS: readonly ScanItemView[] = [
  {
    id: "learn",
    label: "Try it: a one-minute guide",
    kind: "card",
    description: "Key your first letters, with help.",
  },
  {
    id: "start",
    label: "Start talking",
    kind: "card",
    description: "Go to Compose and start writing.",
  },
  {
    id: "tour",
    label: "Show the tour again",
    kind: "card",
    description: "Read the four cards once more.",
  },
  { id: "back", label: UI_WORDS.back, kind: "back" },
];

const ZONES = { dot: "Next", dash: "Choose", menu: "Back" } as const;
const KEY_HINT = keyHint(ZONES);

interface WelcomeChoicesProps {
  /** Must be stable between renders. The App shell builds it once. */
  readonly deps: ScanScreenDeps;
  /** Must be stable between renders. */
  readonly onChoose: (outcome: WelcomeOutcome) => void;
  /** Back, or a long hold: the last card of the tour. Must be stable between renders. */
  readonly onBack: () => void;
}

/**
 * Welcome choices: after the tour, three large cards (Try it, Start talking, Show the tour
 * again), each with one line saying what happens next, then Back.
 *
 * Switch path (one-switch.md): tap moves between the cards and Back and wraps; hold chooses;
 * long hold, or Back, returns to the last card of the tour.
 *
 * Scan order: Try it: a one-minute guide (highlighted first, because trying is the fastest way
 * to understand), Start talking, Show the tour again, Back. It is the only focus order; the
 * brass key has no scan position. Nothing here moves on a timer.
 */
export function WelcomeChoices({ deps, onChoose, onBack }: WelcomeChoicesProps) {
  const options = useMemo(() => ({ title: WELCOME_CHOICES_TITLE, items: ITEMS }), []);
  const choose = useCallback(
    (item: ScanItemView) =>
      onChoose(item.id === "learn" ? "learn" : item.id === "tour" ? "tour" : "start"),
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
      context={`Using: ${sourceLabel(snapshot.activeSource)}`}
      activeSource={snapshot.activeSource}
      timing={snapshot.timing}
      now={snapshot.now}
      pressStartedAt={snapshot.pressStartedAt}
      reducedMotion={reducedMotion}
      zoneNames={ZONES}
      keyHint={KEY_HINT}
      announcement={snapshot.announcement}
      statusText={snapshot.items[snapshot.index]?.label}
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
