import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { ComposeScreen } from "../ui/compose/ComposeScreen";
import { alarmMenuItems, coreMenuItems, phrasesMenuItems, updateMenuItems, vocabularyMenuItems } from "../ui/compose/menu-registry";
import type { ComposeControllerDeps, NavigationTarget } from "../ui/compose/compose-controller";
import type { PhrasesControllerDeps } from "../ui/phrases/phrases-controller";
import { PhrasesScreen } from "../ui/phrases/PhrasesScreen";
import { AlarmOverlay } from "../ui/alarm/AlarmOverlay";
import { LiveRegion } from "../ui/shared/LiveRegion";
import { ReadyNote } from "../ui/shared/ReadyNote";
import { ScreenPlaceholder } from "../ui/shared/ScreenPlaceholder";
import { WelcomeScreen } from "../ui/shared/WelcomeScreen";
import { getServices } from "./services";
import type { AppServices } from "./services";

/** Screen identifiers — no URL router; the app shell owns this value. */
export type Screen = "welcome" | "compose" | "learn" | "phrases" | "settings" | "about";

/** Screens with no scan list, where any press goes to Compose (Welcome and the D5 placeholders). */
const WAKE_SCREENS: ReadonlySet<Screen> = new Set<Screen>(["welcome", "learn", "settings", "about"]);

const PLACEHOLDER_TITLES: Readonly<Record<"learn" | "settings" | "about", string>> = {
  learn: "Learn",
  settings: "Settings",
  about: "About",
};

export interface AppProps {
  /** For tests. `main.tsx` passes none, and the App uses the page's one set of services. */
  readonly services?: AppServices;
  /** For tests. Defaults to Welcome. */
  readonly initialScreen?: Screen;
}

/**
 * The app shell holds one `screen` value and the page's services.
 *
 * Switch routing: the Alarm_Controller is the only subscriber to the real Switch_Hub, started
 * once here. Every screen subscribes to `alarm.screenHub`, which forwards the switch only while
 * the Alarm is idle. While the Alarm is active, the screen stays mounted inside an `inert`
 * container and the AlarmOverlay sits above it; when it stops, the screen value has not changed,
 * so the same screen shows again with the Message and log untouched (they live in the session).
 *
 * Switch paths:
 *   - Welcome, Learn, Settings, About: the first press of any switch moves to Compose. That
 *     press is not keyed: the Compose controller only acts on a release whose press it saw begin.
 *   - Compose: long hold opens the Action_Menu; Phrases opens the Phrases screen, Alarm raises it.
 *   - Phrases: long hold (or Back) in the top list returns to Compose.
 *   - Alarm: a long hold, or the Stop alarm button, stops it from any screen.
 *   - Ready_Note ("Ready offline"): no switch path; it shows once and the release of the next
 *     press hides it. That press works as normal.
 *   - Update_Item: in the Compose Action_Menu, between Alarm and Close, while a new version
 *     waits. Hold, then "Update now" (Cancel is highlighted first) reloads once into it, with
 *     the Message and log carried over.
 */
export function App({ services: given, initialScreen = "welcome" }: AppProps = {}) {
  const services = given ?? getServices();
  const { alarm } = services;
  const [screen, setScreen] = useState<Screen>(initialScreen);
  const alarmSnapshot = useSyncExternalStore(alarm.subscribe, alarm.getSnapshot, alarm.getSnapshot);
  const pwaSnapshot = useSyncExternalStore(services.pwa.subscribe, services.pwa.getSnapshot, services.pwa.getSnapshot);

  // Start the Alarm_Controller (subscribing to the real hub first), then the hub's sources,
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

  useEffect(() => {
    if (!WAKE_SCREENS.has(screen)) return undefined;
    return alarm.screenHub.subscribe((event) => {
      if (event.type !== "down") return;
      // The first press of the session is also the gesture that lets audio start.
      services.sound.ensureRunning();
      setScreen("compose");
    });
  }, [screen, alarm, services]);

  const toPhrases = useCallback((target: NavigationTarget) => setScreen(target), []);
  const toCompose = useCallback(() => setScreen("compose"), []);

  const composeDeps = useMemo<ComposeControllerDeps>(
    () => ({
      hub: services.alarm.screenHub,
      clock: services.clock,
      wallClock: services.wallClock,
      scheduler: services.scheduler,
      speaker: services.speaker,
      sound: services.sound,
      settings: services.settings,
      // Space, Delete, Speak, Phrases, Clear message, Clear learned words, Alarm, Close.
      menuRegistry: [...coreMenuItems, ...vocabularyMenuItems, ...phrasesMenuItems, ...alarmMenuItems],
      // "Update ready" between Alarm and Close, read at each menu open, while an update waits.
      dynamicMenuItems: () =>
        services.pwa.getSnapshot().updateWaiting ? updateMenuItems(services.pwa.requestUpdate) : [],
      suggestions: services.suggestions,
      session: services.session,
    }),
    [services],
  );

  const phrasesDeps = useMemo<PhrasesControllerDeps>(
    () => ({
      hub: services.alarm.screenHub,
      clock: services.clock,
      wallClock: services.wallClock,
      scheduler: services.scheduler,
      speaker: services.speaker,
      sound: services.sound,
      settings: services.settings,
      session: services.session,
      phrases: services.phrases,
    }),
    [services],
  );

  function renderScreen() {
    switch (screen) {
      case "welcome":
        return <WelcomeScreen />;
      case "compose":
        return <ComposeScreen deps={composeDeps} onAlarmRequested={alarm.raise} onNavigate={toPhrases} />;
      case "phrases":
        return <PhrasesScreen deps={phrasesDeps} onLeave={toCompose} />;
      case "learn":
      case "settings":
      case "about":
        return <ScreenPlaceholder title={PLACEHOLDER_TITLES[screen]} />;
    }
  }

  return (
    <>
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
    </>
  );
}
