import { useEffect } from "react";
import { useReducedMotion } from "../shared/useReducedMotion";
import { ActionMenu } from "./ActionMenu";
import { BrassKey } from "./BrassKey";
import { ConversationLog } from "./ConversationLog";
import { HoldMeter } from "./HoldMeter";
import { LetterPauseRing } from "./LetterPauseRing";
import { MessageLine } from "./MessageLine";
import { MorseTree } from "./MorseTree";
import { StatusLine } from "./StatusLine";
import { SuggestionStrip } from "./SuggestionStrip";
import { Tape } from "./Tape";
import { useComposeController } from "./useComposeController";
import type { ComposeControllerDeps } from "./compose-controller";
import "./compose.css";

interface ComposeScreenProps {
  /** Must be stable between renders. The App shell builds it once. */
  readonly deps: ComposeControllerDeps;
  /** Called when the operator keys SOS. The alarm itself is a later spec. */
  readonly onAlarmRequested?: () => void;
}

/**
 * The Compose screen.
 *
 * Switch path: reached from Welcome by the first press of any switch. Tap, hold and long
 * hold on the key make dots, dashes and the action menu. While the menu is open the same
 * gestures scan it (tap next, hold choose, long hold close). There is no other screen to
 * leave to yet, so every route out is through the menu.
 *
 * Scan order: the key is the only switch target; the menu list, when open, scans top to
 * bottom and wraps.
 */
export function ComposeScreen({ deps, onAlarmRequested }: ComposeScreenProps) {
  const { snapshot, controller } = useComposeController(deps);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (!onAlarmRequested) return undefined;
    return controller.onAlarm(onAlarmRequested);
  }, [controller, onAlarmRequested]);

  const { composer, timing, now, menu } = snapshot;
  return (
    <main
      className={`compose${reducedMotion ? " reduced-motion" : ""}${menu.open ? " compose--menu" : ""}`}
      style={{ "--text-scale": snapshot.settings.textScale } as React.CSSProperties}
      data-testid="compose"
    >
      <h1 className="sr-only">Compose</h1>
      <div className="compose__log">
        <ConversationLog log={composer.log} speechUnavailable={snapshot.speechUnavailable} />
      </div>
      <div className="compose__message">
        <MessageLine message={composer.message} />
      </div>
      <div className="compose__tree">
        <MorseTree sequence={snapshot.sequence} />
      </div>
      <div className="compose__tape">
        <Tape entries={composer.tape} now={now} reducedMotion={reducedMotion} />
      </div>
      <div className="compose__suggestions">
        <SuggestionStrip />
      </div>
      <div className="compose__status">
        <StatusLine announcement={snapshot.announcement} />
        {snapshot.nothingToSay ? (
          <p className="compose__nothing" data-testid="nothing-to-say">
            Nothing to say yet. Key a message first.
          </p>
        ) : null}
      </div>
      <div className="compose__key">
        <div className="compose__signals">
          <HoldMeter timing={timing} pressStartedAt={snapshot.pressStartedAt} now={now} reducedMotion={reducedMotion} />
          <LetterPauseRing
            sequence={snapshot.sequence}
            startedAt={snapshot.letterPauseStartedAt}
            letterPauseMs={timing.letterPauseMs}
            now={now}
            reducedMotion={reducedMotion}
          />
        </div>
        <BrassKey pressed={snapshot.pressStartedAt !== null} activeSource={snapshot.activeSource} />
      </div>
      <ActionMenu menu={menu} />
    </main>
  );
}
