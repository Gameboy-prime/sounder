import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { AboutScreen } from "../ui/about/AboutScreen";
import { ComposeScreen } from "../ui/compose/ComposeScreen";
import type { NavigationTarget } from "../ui/compose/menu-registry";
import { LearnScreen } from "../ui/learn/LearnScreen";
import type { LearnOpening } from "../ui/learn/learn-controller-types";
import { PhrasesScreen } from "../ui/phrases/PhrasesScreen";
import { SettingsScreen } from "../ui/settings/SettingsScreen";
import { AlarmOverlay } from "../ui/alarm/AlarmOverlay";
import { resolveReducedMotion, resolveTheme } from "../ui/shared/display-preferences";
import { LiveRegion } from "../ui/shared/LiveRegion";
import { ReadyNote } from "../ui/shared/ReadyNote";
import { ReducedMotionContext } from "../ui/shared/useReducedMotion";
import { PressControlContext, StrayKeyContext } from "../ui/shared/usePressControl";
import { useSystemPreferences } from "../ui/shared/useSystemPreferences";
import { WelcomeChoices } from "../ui/shared/WelcomeChoices";
import type { WelcomeOutcome } from "../ui/shared/WelcomeChoices";
import { WelcomeScreen } from "../ui/shared/WelcomeScreen";
import { LAST_CARD } from "../ui/tour/tour-nav";
import type { TourExit, TourMode } from "../ui/tour/tour-nav";
import { TourScreen } from "../ui/tour/TourScreen";
import { buildScreenDeps } from "./screen-deps";
import { getServices } from "./services";
import type { AppServices } from "./services";
import { useDocumentDisplay } from "./useDocumentDisplay";

/** Screen identifiers — no URL router; the app shell owns this value. */
export type Screen = "welcome" | "tour" | "compose" | "learn" | "phrases" | "settings" | "about";

const LESSON_LIST: LearnOpening = { kind: "list" };
const GUIDE_FROM_WELCOME: LearnOpening = { kind: "guide", from: "welcome" };

export interface AppProps {
  /** For tests. `main.tsx` passes none, and the App uses the page's one set of services. */
  readonly services?: AppServices;
  /** For tests. Defaults to Welcome. */
  readonly initialScreen?: Screen;
}

/** Applies the theme, text size and motion from Settings (or the system, until chosen). */
function useDisplay(services: AppServices): boolean {
  const settings = useSyncExternalStore(
    services.settings.subscribe,
    services.settings.getSettings,
    services.settings.getSettings,
  );
  const system = useSystemPreferences();
  const reducedMotion = resolveReducedMotion(settings.reducedMotion, system);
  useDocumentDisplay({
    theme: resolveTheme(settings.theme, system),
    textScale: settings.textScale,
    reducedMotion,
    motionForced: settings.reducedMotion === "off",
  });
  return reducedMotion;
}

/**
 * The app shell holds one `screen` value and the page's services.
 *
 * Switch routing: the alarm controller is the only subscriber to the real switch hub, started
 * once here. Every screen subscribes to `alarm.screenHub`, which forwards the switch only while
 * the Alarm is idle. While the Alarm is active, the screen stays mounted inside an `inert`
 * container and the AlarmOverlay sits above it; when it stops, the same screen shows again.
 *
 * Switch paths:
 *   - Welcome: the first press of any switch wakes the app. On a new device it shows the tour
 *     (How Sounder works), which ends on the welcome choices (Try it, Start talking, Show the
 *     tour again, Back); once a choice is stored, the first press opens Compose.
 *   - Tour: tap next card, hold skip, long hold back (from the first card, to Welcome).
 *   - Compose: long hold opens the action menu; Phrases opens Phrases; More opens How it works,
 *     Settings, Learn and About; Alarm raises it. How it works replays the tour and returns to
 *     Compose.
 *   - Phrases, Settings, Learn, About: long hold (or Back) at the top level returns to Compose.
 *   - Alarm: a long hold, or the Stop alarm button, stops it from any screen.
 *   - Ready note and Update item: the note hides on the next release; the Update item waits in
 *     the menu between Alarm and Close.
 */
export function App({ services: given, initialScreen = "welcome" }: AppProps = {}) {
  const services = given ?? getServices();
  const { alarm } = services;
  const deps = useMemo(() => buildScreenDeps(services), [services]);
  const [screen, setScreen] = useState<Screen>(initialScreen);
  const [choosing, setChoosing] = useState(false);
  const [tourMode, setTourMode] = useState<TourMode>("first-run");
  const [tourCard, setTourCard] = useState(0);
  const [learnOpening, setLearnOpening] = useState<LearnOpening>(LESSON_LIST);
  const alarmSnapshot = useSyncExternalStore(alarm.subscribe, alarm.getSnapshot, alarm.getSnapshot);
  const pwaSnapshot = useSyncExternalStore(
    services.pwa.subscribe,
    services.pwa.getSnapshot,
    services.pwa.getSnapshot,
  );
  const reducedMotion = useDisplay(services);

  // Start the alarm controller (subscribing to the real hub first), then the hub's sources,
  // then the PWA status (a passive listener on the screen hub, and the service worker).
  useEffect(() => {
    alarm.start();
    services.hub.start();
    services.pwa.start();
    services.strayKeys.start();
    return () => {
      services.strayKeys.stop();
      services.pwa.stop();
      alarm.stop();
      services.hub.stop();
    };
  }, [alarm, services]);

  const toCompose = useCallback(() => setScreen("compose"), []);
  const showTour = useCallback((mode: TourMode, card: number) => {
    setTourMode(mode);
    setTourCard(card);
    setChoosing(false);
    setScreen("tour");
  }, []);
  // The release of the first press is the cue, so the next screen never sees a press it did
  // not see begin. A new device sees the tour; a returning one goes straight to Compose.
  const afterWelcomePress = useCallback(() => {
    if (services.welcomeChoice.get() === null) showTour("first-run", 0);
    else setScreen("compose");
  }, [services, showTour]);
  const afterTour = useCallback((exit: TourExit) => {
    if (exit.type === "compose") {
      setScreen("compose");
      return;
    }
    setScreen("welcome");
    setChoosing(exit.type === "choices");
  }, []);

  const navigate = useCallback(
    (target: NavigationTarget) => {
      if (target === "tour") {
        // Replaying the tour teaches the first-session hints again.
        services.hints.startOver();
        showTour("replay", 0);
        return;
      }
      if (target === "learn") setLearnOpening(LESSON_LIST);
      setScreen(target);
    },
    [services, showTour],
  );
  const chooseWelcome = useCallback(
    (outcome: WelcomeOutcome) => {
      if (outcome === "tour") {
        showTour("first-run", 0);
        return;
      }
      // A new operator's first choice also starts the first-session hints. A device that chose
      // before this feature has no hint record, which reads as every hint done.
      if (services.welcomeChoice.get() === null) services.hints.startOver();
      services.welcomeChoice.set(outcome);
      setChoosing(false);
      if (outcome === "learn") {
        setLearnOpening(GUIDE_FROM_WELCOME);
        setScreen("learn");
      } else {
        setScreen("compose");
      }
    },
    [services, showTour],
  );
  // Back from the choices returns to the last card of the tour.
  const backToTour = useCallback(() => showTour("first-run", LAST_CARD), [showTour]);

  function renderScreen() {
    switch (screen) {
      case "welcome":
        return choosing ? (
          <WelcomeChoices deps={deps.scanScreen} onChoose={chooseWelcome} onBack={backToTour} />
        ) : (
          <WelcomeScreen deps={deps.welcome} onWake={afterWelcomePress} />
        );
      case "tour":
        return <TourScreen deps={deps.tour} mode={tourMode} card={tourCard} onExit={afterTour} />;
      case "compose":
        return (
          <ComposeScreen
            deps={deps.compose}
            onAlarmRequested={alarm.raise}
            onNavigate={navigate}
            alarmStopped={alarmSnapshot.stoppedNotice}
          />
        );
      case "phrases":
        return <PhrasesScreen deps={deps.phrases} onLeave={toCompose} />;
      case "settings":
        return <SettingsScreen deps={deps.settings} onLeave={toCompose} />;
      case "about":
        return <AboutScreen deps={deps.scanScreen} onLeave={toCompose} />;
      case "learn":
        return (
          <LearnScreen
            deps={deps.learn}
            opening={learnOpening}
            onLeave={toCompose}
            onAlarm={alarm.raise}
          />
        );
    }
  }

  return (
    <ReducedMotionContext.Provider value={reducedMotion}>
      <PressControlContext.Provider value={services.pressControl}>
        <StrayKeyContext.Provider value={services.strayKeys}>
          <div
            className="app__screen"
            data-testid="app-screen"
            data-screen={screen}
            data-offline-ready={pwaSnapshot.offlineReady ? "true" : "false"}
            inert={alarmSnapshot.active}
          >
            {renderScreen()}
          </div>
          <ReadyNote visible={pwaSnapshot.readyNote === "shown"} />
          {alarmSnapshot.active ? (
            <AlarmOverlay controller={alarm} snapshot={alarmSnapshot} />
          ) : null}
          <LiveRegion announcement={alarmSnapshot.stoppedAnnouncement} />
          <LiveRegion announcement={pwaSnapshot.announcement} />
        </StrayKeyContext.Provider>
      </PressControlContext.Provider>
    </ReducedMotionContext.Provider>
  );
}
