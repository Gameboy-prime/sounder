import type { ReactNode } from "react";
import type { EffectiveTiming } from "../../engine";
import type { SwitchSource } from "../../input";
import { BrassKey } from "./BrassKey";
import { Header } from "./Header";
import { HoldMeter } from "./HoldMeter";
import type { HoldZone } from "./hold-meter";
import { LiveRegion } from "./LiveRegion";
import type { LiveAnnouncement } from "./announce";
import "../compose/compose.css";
import "./switch-screen.css";

interface SwitchScreenFrameProps {
  readonly testId: string;
  /** The screen name for assistive technology, in the Header. */
  readonly screenName: string;
  /** The visible title in Fraunces. */
  readonly title: string;
  readonly titleId: string;
  /** A quiet line above the title, such as the Settings group. */
  readonly eyebrow?: string | null;
  readonly activeSource: SwitchSource | null;
  readonly timing: EffectiveTiming;
  readonly now: number;
  readonly pressStartedAt: number | null;
  readonly reducedMotion: boolean;
  readonly zoneNames: Readonly<Record<HoldZone, string>>;
  readonly keyHint: string;
  readonly announcement: LiveAnnouncement;
  /** Persistent lines under the title (no voices, cannot save). */
  readonly notices?: readonly string[];
  readonly dataView?: string;
  readonly children: ReactNode;
}

/**
 * The frame every scan-list screen (Settings, About, Welcome choices, Learn) shares with Compose and Phrases:
 * the Header, a title in Fraunces, the content, a status line repeating the latest
 * announcement, the hold meter and the brass key at the bottom, and a polite live region.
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
  eyebrow,
  activeSource,
  timing,
  now,
  pressStartedAt,
  reducedMotion,
  zoneNames,
  keyHint,
  announcement,
  notices = [],
  dataView,
  children,
}: SwitchScreenFrameProps) {
  return (
    <main
      className={`switch-screen${reducedMotion ? " reduced-motion" : ""}`}
      data-testid={testId}
      data-view={dataView}
    >
      <div className="switch-screen__page">
        <div className="switch-screen__header">
          <Header activeSource={activeSource} timing={timing} title={screenName} />
        </div>
        <div className="switch-screen__heading">
          {eyebrow ? <p className="switch-screen__eyebrow">{eyebrow}</p> : null}
          <h2 id={titleId} className="switch-screen__title" data-testid="screen-title">
            {title}
          </h2>
        </div>
        {notices.map((notice) => (
          <p key={notice} className="switch-screen__notice" data-testid="screen-notice">
            {notice}
          </p>
        ))}
        <div className="switch-screen__content">{children}</div>
        <div className="switch-screen__controls">
          {/* The visible twin of the live region, so every cue has text on screen. */}
          <p className="switch-screen__status" aria-hidden="true" data-testid="screen-status">
            {announcement.text}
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
      <LiveRegion announcement={announcement} />
    </main>
  );
}
