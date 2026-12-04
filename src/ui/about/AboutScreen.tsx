import { useMemo } from "react";
import { keyHint } from "../shared/key-hint";
import type { ScanItemView } from "../shared/ScanList";
import { ScanList } from "../shared/ScanList";
import type { ScanScreenDeps } from "../shared/scan-screen-controller";
import { SwitchScreenFrame } from "../shared/SwitchScreenFrame";
import { useReducedMotion } from "../shared/useReducedMotion";
import { useScanScreen } from "../shared/useScanScreen";
import {
  ABOUT_SECTIONS,
  ABOUT_TITLE,
  APP_LICENCE,
  APP_VERSION,
  CREDITS,
  DISCLAIMER,
  PRIVACY,
  STORY,
} from "./about-content";
import type { AboutSectionId } from "./about-content";
import { Timeline } from "./Timeline";
import { UI_WORDS } from "../shared/ui-words";
import "./about.css";

interface AboutScreenProps {
  /** Must be stable between renders. The App shell builds it once. */
  readonly deps: ScanScreenDeps;
  /** Called on a hold or a long hold. The App shows Compose. */
  readonly onLeave: () => void;
}

const ZONES = { dot: "Next", dash: "Back", menu: "Back" } as const;
const KEY_HINT = keyHint(ZONES);

const ITEMS: readonly ScanItemView[] = [
  ...ABOUT_SECTIONS.map((section) => ({
    id: section.id,
    label: section.heading,
    kind: "card" as const,
  })),
  { id: "back", label: UI_WORDS.back, kind: "back" },
];

function SectionBody({ id }: { readonly id: AboutSectionId }) {
  switch (id) {
    case "story":
      return (
        <span className="about__story">
          {STORY.map((line) => (
            <span key={line} className="about__line">
              {line}
            </span>
          ))}
        </span>
      );
    case "timeline":
      return <Timeline />;
    case "disclaimer":
      return <span className="about__text">{DISCLAIMER}</span>;
    case "privacy":
      return <span className="about__text">{PRIVACY}</span>;
    case "credits":
      return (
        <span className="about__credits">
          <span className="about__text">
            Sounder is open source under the {APP_LICENCE} licence.
          </span>
          {CREDITS.map((credit) => (
            <span key={credit.name} className="about__credit">
              <span className="about__credit-name">{credit.name}</span>
              <span className="about__credit-detail">
                {credit.use}. {credit.source}. {credit.licence}.
              </span>
            </span>
          ))}
        </span>
      );
    case "version":
      return (
        <span className="about__version" data-testid="about-version">
          Version {APP_VERSION}
        </span>
      );
  }
}

const renderBody = (item: ScanItemView) =>
  item.kind === "back" ? null : <SectionBody id={item.id as AboutSectionId} />;

/**
 * The About screen: a typographic page with the story, a three-mark timeline, the medical
 * disclaimer, the privacy promise, the licence and credits, and the version.
 *
 * Switch path (one-switch.md):
 *   - Reach: in Compose, long hold opens the menu; tap to More, hold; tap to About, hold.
 *   - Move: tap brings the next section into view and announces its heading; it wraps after Back.
 *   - Leave: a hold on any section, a hold on Back, or a long hold returns to Compose.
 *
 * Scan order: Story, Timeline, Not a medical device, Privacy, Licence and credits, Version, Back,
 * one highlighted at a time. It is the only focus order; the brass key has no scan position.
 * Nothing here moves on a timer.
 */
export function AboutScreen({ deps, onLeave }: AboutScreenProps) {
  const options = useMemo(() => ({ title: ABOUT_TITLE, items: ITEMS }), []);
  const snapshot = useScanScreen(deps, options, { onChoose: onLeave, onBack: onLeave });
  const reducedMotion = useReducedMotion();

  return (
    <SwitchScreenFrame
      testId="about"
      screenName="About"
      title={ABOUT_TITLE}
      titleId="about-title"
      activeSource={snapshot.activeSource}
      timing={snapshot.timing}
      now={snapshot.now}
      pressStartedAt={snapshot.pressStartedAt}
      reducedMotion={reducedMotion}
      zoneNames={ZONES}
      keyHint={KEY_HINT}
      announcement={snapshot.announcement}
    >
      <ScanList
        titleId="about-title"
        items={snapshot.items}
        index={snapshot.index}
        reducedMotion={reducedMotion}
        renderBody={renderBody}
      />
    </SwitchScreenFrame>
  );
}
