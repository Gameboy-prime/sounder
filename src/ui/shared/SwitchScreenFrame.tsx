import type { ReactNode } from "react";
import type { EffectiveTiming } from "../../engine";
import type { SwitchSource } from "../../input";
import { BrassKey } from "./BrassKey";
import { Header } from "./Header";
import { HoldMeter } from "./HoldMeter";
import type { HoldZone } from "./hold-meter";
import { LiveRegion } from "./LiveRegion";
import type { LiveAnnouncement } from "./announce";
import { screenLabel } from "./screen-label";
import { StrayKeyLiveRegion } from "./StrayKeyLiveRegion";
import { useStrayKeyNotice } from "./usePressControl";
import "../compose/compose.css";
import "./desktop-layout.css";
import "./switch-screen.css";

interface SwitchScreenFrameProps {
  readonly testId: string;
  /** The screen name for assistive technology, in the Header. */
  readonly screenName: string;
  /** The visible title in Fraunces. */
  readonly title: string;
  readonly titleId: string;
  /**
   * The context the screen sits in (the Settings group, "Learn", the switch in use), or null.
   * The frame turns it into the small label above the title by one rule, `screenLabel`.
   */
  readonly context?: string | null;
  readonly activeSource: SwitchSource | null;
  readonly timing: EffectiveTiming;
  readonly now: number;
  readonly pressStartedAt: number | null;
  readonly reducedMotion: boolean;
  readonly zoneNames: Readonly<Record<HoldZone, string>>;
  readonly keyHint: string;
  readonly announcement: LiveAnnouncement;
  /**
   * The short line shown on screen as the twin of the live region, when the announcement is
   * longer than a status line can hold (the tour reads a whole card aloud). Default: the
   * announcement itself.
   */
  readonly statusText?: string;
  /** Small information beside the title, on its line (the tour's progress marks). */
  readonly headingAside?: ReactNode;
  /** Persistent lines under the title (no voices, cannot save). */
  readonly notices?: readonly string[];
  readonly dataView?: string;
  readonly children: ReactNode;
}

/**
 * The frame every scan-list screen (Settings, About, Welcome choices, Learn, the tour) shares
 * with Compose and Phrases: the Header, a title in Fraunces, the content, a status line
 * repeating the latest announcement, the hold meter and the brass key, and a polite live
 * region. It sits on the shared page grid (desktop-layout.css), so the key is where it is on
 * Compose: the content in the left column, the controls in the right.
 *
 * Switch path: none of its own. The brass key is the pointer switch target; the screen's
 * controller reads every press. Nothing here moves on a timer.
 *
 * Scan order: the one scan list in `children` is the only focus order, with one highlighted
 * item. The brass key has no scan position (it is the switch itself); the header, title,
 * notices, status line and meter are information only.
 */
export function SwitchScreenFrame({
  testId,
  screenName,
  title,
  titleId,
  context,
  activeSource,
  timing,
  now,
  pressStartedAt,
  reducedMotion,
  zoneNames,
  keyHint,
  announcement,
  statusText,
  headingAside,
  notices = [],
  dataView,
  children,
}: SwitchScreenFrameProps) {
  const label = screenLabel(title, context);
  const stray = useStrayKeyNotice();
  return (
    <main
      className={`screen switch-screen${reducedMotion ? " reduced-motion" : ""}`}
      data-testid={testId}
      data-view={dataView}
    >
      <div className="screen__page">
        <div className="screen__col screen__col--left">
          <div className="switch-screen__header">
            <Header activeSource={activeSource} timing={timing} title={screenName} />
          </div>
          <div className="switch-screen__heading">
            <div className="switch-screen__titles">
              {label ? <p className="switch-screen__eyebrow">{label}</p> : null}
              <h2 id={titleId} className="switch-screen__title" data-testid="screen-title">
                {title}
              </h2>
            </div>
            {headingAside}
          </div>
          {notices.map((notice) => (
            <p key={notice} className="switch-screen__notice" data-testid="screen-notice">
              {notice}
            </p>
          ))}
          <div className="switch-screen__content">{children}</div>
        </div>
        <div className="screen__col screen__col--right">
          <div className="screen__controls">
            {/* The visible twin of the live region, so every cue has text on screen. */}
            <p className="switch-screen__status" aria-hidden="true" data-testid="screen-status">
              {stray?.text ?? statusText ?? announcement.text}
            </p>
            <div className="meter-row">
              <HoldMeter
                timing={timing}
                pressStartedAt={pressStartedAt}
                now={now}
                reducedMotion={reducedMotion}
                zoneNames={zoneNames}
              />
            </div>
            <div className="switch-screen__key">
              <BrassKey
                pressed={pressStartedAt !== null}
                activeSource={activeSource}
                hint={keyHint}
              />
            </div>
          </div>
        </div>
      </div>
      <LiveRegion announcement={announcement} />
      <StrayKeyLiveRegion />
    </main>
  );
}
