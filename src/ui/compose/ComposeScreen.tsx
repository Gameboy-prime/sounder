import { useEffect, useRef } from "react";
import { BrassKey } from "../shared/BrassKey";
import { Header } from "../shared/Header";
import { HoldMeter } from "../shared/HoldMeter";
import { LiveRegion } from "../shared/LiveRegion";
import type { LiveAnnouncement } from "../shared/announce";
import { holdMeterZone } from "../shared/hold-meter";
import { emptyTapeText, firstLetterPrompt } from "../shared/keyboard-detection";
import { useElementHeight } from "../shared/useElementHeight";
import { usePressControl, useStrayKeyNotice } from "../shared/usePressControl";
import { useReducedMotion } from "../shared/useReducedMotion";
import { useWideScreen } from "../shared/useWideScreen";
import { ActionMenu } from "./ActionMenu";
import { ConversationLog } from "./ConversationLog";
import { LetterPauseRing } from "./LetterPauseRing";
import { MessageLine } from "./MessageLine";
import { MorseTree } from "./MorseTree";
import { StatusLine } from "./StatusLine";
import { SuggestionStrip } from "./SuggestionStrip";
import { Tape } from "./Tape";
import { useComposeController } from "./useComposeController";
import type { ComposeControllerDeps } from "./compose-controller-types";
import { NOTHING_TO_SAY } from "./composer-link";
import { PaperSlip } from "./PaperSlip";
import type { NavigationTarget } from "./menu-registry";
import "../shared/desktop-layout.css";
import "../shared/scan-list.css";
import "../shared/signature-moments.css";
import "../shared/switch-screen.css";
import "./compose.css";

/** How many spoken messages the log shows on a laptop, where it fills the left column. */
const WIDE_LOG_ENTRIES = 12;

interface ComposeScreenProps {
  /** Must be stable between renders. The App shell builds it once. */
  readonly deps: ComposeControllerDeps;
  /** Called when the operator keys SOS or chooses Alarm in the menu. */
  readonly onAlarmRequested?: () => void;
  /** Called after the menu closes when the operator chooses Phrases. */
  readonly onNavigate?: (target: NavigationTarget) => void;
  /**
   * "Alarm stopped" after the Alarm stops, until the next press. The status line shows it in
   * place of the last announcement ("Alarm"), as the text twin of the stop.
   */
  readonly alarmStopped?: LiveAnnouncement | null;
}

/**
 * The Compose screen.
 *
 * Switch path: reached from Welcome by the first press of any switch (and, once the App shows
 * the Phrases screen, from Phrases by a long hold or its Back item). Tap, hold and long hold
 * on the key make dots, dashes and the action menu. While the menu is open the same gestures
 * scan it (tap next, hold choose, long hold close). Every route out is through the menu:
 * Phrases (right after Speak) asks the App for the Phrases screen, and Alarm (before Close)
 * raises the alarm, as keyed SOS does.
 *
 * Suggestions: the strip under the message shows up to three. A long hold opens the menu
 * with the top suggestion highlighted, so a hold then accepts it; taps reach the others.
 *
 * Scan order: the key is the only switch target; the menu list, when open, scans top to
 * bottom and wraps. Everything else on the screen is information.
 *
 * Layout: one column on phones (header, log, message, suggestions, tree, tape, meter row,
 * status, key) and two columns from 1024 px. The left column holds the header, log, message
 * and suggestions; the right holds the tree, tape and the controls (meter row, status, key).
 * The controls sit above the menu's scrim, so the key and the meter stay visible.
 */
export function ComposeScreen({
  deps,
  onAlarmRequested,
  onNavigate,
  alarmStopped = null,
}: ComposeScreenProps) {
  const { snapshot, controller } = useComposeController(
    deps,
    onNavigate ? { onNavigate } : undefined,
  );
  const reducedMotion = useReducedMotion();
  const wide = useWideScreen();
  const controlsRef = useRef<HTMLDivElement>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const controlsHeight = useElementHeight(controlsRef);

  useEffect(() => {
    if (!onAlarmRequested) return undefined;
    return controller.onAlarm(onAlarmRequested);
  }, [controller, onAlarmRequested]);

  const { composer, timing, now, menu } = snapshot;
  const control = usePressControl(snapshot.activeSource);
  const stray = useStrayKeyNotice();
  const holdZone =
    snapshot.pressStartedAt === null
      ? null
      : holdMeterZone(now - snapshot.pressStartedAt, timing).zone;
  return (
    <main
      className={`screen compose${reducedMotion ? " reduced-motion" : ""}${menu.open ? " compose--menu" : ""}`}
      style={
        {
          "--text-scale": snapshot.settings.textScale,
          "--controls-height": `${controlsHeight}px`,
        } as React.CSSProperties
      }
      data-testid="compose"
      data-word-list={snapshot.wordListStatus}
    >
      <div className="compose__page screen__page">
        <div className="compose__col compose__col--left screen__col screen__col--left">
          <div className="compose__header">
            <Header activeSource={snapshot.activeSource} timing={timing} />
          </div>
          <div className="compose__log" ref={logRef}>
            <ConversationLog
              log={composer.log}
              speechUnavailable={snapshot.speechUnavailable}
              wordListUnavailable={snapshot.wordListStatus === "failed"}
              maxEntries={wide ? WIDE_LOG_ENTRIES : 3}
            />
          </div>
          <div className="compose__message">
            <MessageLine message={composer.message} emptyText={firstLetterPrompt(control)} />
            {snapshot.lastSpoken && !reducedMotion ? (
              <PaperSlip
                key={snapshot.lastSpoken.id}
                text={snapshot.lastSpoken.text}
                logRef={logRef}
                onDone={controller.clearSpoken}
              />
            ) : null}
          </div>
          <div className="compose__suggestions">
            <SuggestionStrip suggestions={snapshot.suggestions} />
          </div>
        </div>
        <div className="compose__col compose__col--right screen__col screen__col--right">
          <div className="compose__tree">
            <MorseTree sequence={snapshot.sequence} />
          </div>
          <div className="compose__tape">
            <Tape
              entries={composer.tape}
              now={now}
              reducedMotion={reducedMotion}
              emptyText={emptyTapeText(control)}
            />
          </div>
          <div className="compose__controls screen__controls" ref={controlsRef}>
            <div className="meter-row">
              <HoldMeter
                timing={timing}
                pressStartedAt={snapshot.pressStartedAt}
                now={now}
                reducedMotion={reducedMotion}
              />
              <LetterPauseRing
                sequence={snapshot.sequence}
                startedAt={snapshot.letterPauseStartedAt}
                letterPauseMs={timing.letterPauseMs}
                now={now}
                reducedMotion={reducedMotion}
              />
            </div>
            <div
              className={`compose__status${snapshot.hintsPending ? " compose__status--hints" : ""}`}
            >
              <StatusLine
                announcement={snapshot.announcement}
                holdZone={holdZone}
                notice={
                  stray?.text ??
                  alarmStopped?.text ??
                  (snapshot.notice === "learned-cleared" ? "Learned words cleared" : null)
                }
                hint={snapshot.hint}
              />
              {snapshot.nothingToSay ? (
                <p className="compose__nothing" data-testid="nothing-to-say">
                  {NOTHING_TO_SAY}
                </p>
              ) : null}
            </div>
            <div className="compose__key">
              <BrassKey
                pressed={snapshot.pressStartedAt !== null}
                activeSource={snapshot.activeSource}
              />
            </div>
          </div>
        </div>
      </div>
      <ActionMenu menu={menu} />
      {/* A hint is read once here; the status line shows it without reading it again. */}
      <LiveRegion announcement={snapshot.hintAnnouncement} />
    </main>
  );
}
