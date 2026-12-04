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
import { useSystemPreferences } from "../ui/shared/useSystemPreferences";
import { WelcomeChoices } from "../ui/shared/WelcomeChoices";
import { WelcomeScreen } from "../ui/shared/WelcomeScreen";
import type { WelcomeChoice } from "../state";
import { buildScreenDeps } from "./screen-deps";
import { getServices } from "./services";
import type { AppServices } from "./services";
import { useDocumentDisplay } from "./useDocumentDisplay";

/** Screen identifiers — no URL router; the app shell owns this value. */
export type Screen = "welcome" | "compose" | "learn" | "phrases" | "settings" | "about";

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
 * The first press on Welcome: it lets audio start, and when it ends, welcome choices show, or
 * Compose when a choice is stored. The release is the cue, so the next screen
 * never sees a press it did not see begin.
 */
function useWelcomePress(
  services: AppServices,
  active: boolean,
  onEnd: (choice: WelcomeChoice | null) => void,
): void {
  useEffect(() => {
    if (!active) return undefined;
    let down = false;
    return services.alarm.screenHub.subscribe((event) => {
      if (event.type === "down") {
        down = true;
        services.sound.ensureRunning();
        return;
      }
      if (down) onEnd(services.welcomeChoice.get());
    });
  }, [active, services, onEnd]);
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
 *   - Welcome: the first press of any switch ends on welcome choices (Start talking, Learn Morse
 *     first, Back), or on Compose once a choice is stored.
 *   - Compose: long hold opens the action menu; Phrases opens Phrases; More opens Settings, Learn
 *     and About; Alarm raises it.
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
    return () => {
      services.pwa.stop();
      alarm.stop();
      services.hub.stop();
    };
  }, [alarm, services]);

  const toCompose = useCallback(() => setScreen("compose"), []);
  const afterWelcomePress = useCallback((choice: WelcomeChoice | null) => {
    if (choice === null) setChoosing(true);
    else setScreen("compose");
  }, []);
  useWelcomePress(services, screen === "welcome" && !choosing, afterWelcomePress);

  const navigate = useCallback((target: NavigationTarget) => {
    if (target === "learn") setLearnOpening(LESSON_LIST);
    setScreen(target);
  }, []);
  const chooseWelcome = useCallback(
    (choice: WelcomeChoice) => {
      services.welcomeChoice.set(choice);
      setChoosing(false);
      if (choice === "learn") {
        setLearnOpening(GUIDE_FROM_WELCOME);
        setScreen("learn");
      } else {
        setScreen("compose");
      }
    },
    [services],
  );
  const backToWelcome = useCallback(() => setChoosing(false), []);

  function renderScreen() {
    switch (screen) {
      case "welcome":
        return choosing ? (
          <WelcomeChoices deps={deps.scanScreen} onChoose={chooseWelcome} onBack={backToWelcome} />
        ) : (
          <WelcomeScreen />
        );
      case "compose":
        return (
          <ComposeScreen deps={deps.compose} onAlarmRequested={alarm.raise} onNavigate={navigate} />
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
      {alarmSnapshot.active ? <AlarmOverlay controller={alarm} snapshot={alarmSnapshot} /> : null}
      <LiveRegion announcement={alarmSnapshot.stoppedAnnouncement} />
      <LiveRegion announcement={pwaSnapshot.announcement} />
    </ReducedMotionContext.Provider>
  );
}
