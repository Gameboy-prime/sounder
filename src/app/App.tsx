import { useEffect, useMemo, useState } from "react";
import { ComposeScreen } from "../ui/compose/ComposeScreen";
import { coreMenuItems, vocabularyMenuItems } from "../ui/compose/menu-registry";
import type { ComposeControllerDeps } from "../ui/compose/compose-controller";
import { WelcomeScreen } from "../ui/shared/WelcomeScreen";
import { getServices } from "./services";

/** Screen identifiers — no URL router; the app shell owns this value. */
export type Screen = "welcome" | "compose" | "learn" | "phrases" | "settings" | "about";

/**
 * The app shell holds one `screen` value.
 *
 * Switch path for Welcome: the first press of any switch (key, tap, gamepad button) moves
 * to Compose. That press is not keyed: the Compose controller only acts on a release whose
 * press it saw begin.
 */
export function App() {
  const services = getServices();
  const [screen, setScreen] = useState<Screen>("welcome");

  useEffect(() => {
    if (screen !== "welcome") return undefined;
    const off = services.hub.subscribe((event) => {
      if (event.type !== "down") return;
      // The first press of the session is also the gesture that lets audio start.
      services.sound.ensureRunning();
      setScreen("compose");
    });
    services.hub.start();
    return () => {
      off();
      // The hub keeps running into Compose; it is stopped by the controller or on unload.
    };
  }, [screen, services]);

  const deps = useMemo<ComposeControllerDeps>(
    () => ({
      hub: services.hub,
      clock: services.clock,
      wallClock: services.wallClock,
      scheduler: services.scheduler,
      speaker: services.speaker,
      sound: services.sound,
      settings: services.settings,
      menuRegistry: [...coreMenuItems, ...vocabularyMenuItems],
      suggestions: services.suggestions,
    }),
    [services],
  );

  if (screen === "compose") return <ComposeScreen deps={deps} />;
  return <WelcomeScreen />;
}
