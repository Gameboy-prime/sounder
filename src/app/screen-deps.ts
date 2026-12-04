/**
 * The dependencies of every screen, built once from the page's services so each screen's
 * controller receives a stable object. The Data group's actions live here because they reach
 * stores that only the App holds together.
 */

import { LESSONS } from "../data";
import {
  alarmMenuItems,
  coreMenuItems,
  moreMenuItems,
  phrasesMenuItems,
  updateMenuItems,
  vocabularyMenuItems,
} from "../ui/compose/menu-registry";
import type { ComposeControllerDeps } from "../ui/compose/compose-controller-types";
import type { LearnControllerDeps } from "../ui/learn/learn-controller-types";
import type { PhrasesControllerDeps } from "../ui/phrases/phrases-controller";
import type { SettingsControllerDeps } from "../ui/settings/settings-controller";
import { resolveReducedMotion, resolveTheme } from "../ui/shared/display-preferences";
import type { ScanScreenDeps } from "../ui/shared/scan-screen-controller";
import { readSystemPreferences } from "../ui/shared/useSystemPreferences";
import type { WelcomeScreenDeps } from "../ui/shared/WelcomeScreen";
import type { TourControllerDeps } from "../ui/tour/tour-controller";
import { LESSON_LENGTHS } from "./services";
import type { AppServices } from "./services";

export interface ScreenDeps {
  readonly welcome: WelcomeScreenDeps;
  readonly tour: TourControllerDeps;
  readonly compose: ComposeControllerDeps;
  readonly phrases: PhrasesControllerDeps;
  readonly settings: SettingsControllerDeps;
  /** About and welcome choices: one fixed scan list each. */
  readonly scanScreen: ScanScreenDeps;
  readonly learn: LearnControllerDeps;
}

function clearLog(services: AppServices): void {
  const composer = services.session.getComposer();
  services.session.setComposer({ ...composer, log: [] });
}

/** Reset everything: Voice, Sound and Display, learned words, phrases, lessons, the welcome choice, the hints and the log. Input and Timing stay. */
function resetEverything(services: AppServices): void {
  services.settings.resetVoiceSoundDisplay();
  services.suggestions.clearLearned();
  services.phrases.restoreDefaults();
  services.learnProgress.reset();
  services.welcomeChoice.clear();
  services.hints.clear();
  clearLog(services);
}

export function buildScreenDeps(services: AppServices): ScreenDeps {
  const switches = {
    hub: services.alarm.screenHub,
    clock: services.clock,
    scheduler: services.scheduler,
    sound: services.sound,
  };
  const reducedMotion = () =>
    resolveReducedMotion(services.settings.getSettings().reducedMotion, readSystemPreferences());
  return {
    welcome: { ...switches, reducedMotion },
    tour: {
      ...switches,
      session: services.session,
      settings: services.settings,
      reducedMotion,
      pressControl: services.pressControl,
    },
    compose: {
      ...switches,
      wallClock: services.wallClock,
      speaker: services.speaker,
      settings: services.settings,
      // Space, Delete, Speak, Phrases, Clear message, Clear learned words, More, Alarm, Close.
      menuRegistry: [
        ...coreMenuItems,
        ...vocabularyMenuItems,
        ...phrasesMenuItems,
        ...moreMenuItems,
        ...alarmMenuItems,
      ],
      // "Update ready" between Alarm and Close, read at each menu open, while an update waits.
      dynamicMenuItems: () =>
        services.pwa.getSnapshot().updateWaiting ? updateMenuItems(services.pwa.requestUpdate) : [],
      suggestions: services.suggestions,
      session: services.session,
      haptics: services.haptics,
      hints: services.hints,
      pressControl: services.pressControl,
    },
    phrases: {
      ...switches,
      wallClock: services.wallClock,
      speaker: services.speaker,
      settings: services.settings,
      session: services.session,
      phrases: services.phrases,
    },
    settings: {
      ...switches,
      switches: services.hub,
      keys: services.env.windowTarget,
      strayKeys: services.strayKeys,
      speaker: services.speaker,
      settings: services.settings,
      session: services.session,
      vibrationSupported: services.vibrationSupported,
      systemTheme: () => resolveTheme(null, readSystemPreferences()),
      data: {
        "clear-log": () => clearLog(services),
        "clear-learned": () => services.suggestions.clearLearned(),
        "reset-all": () => resetEverything(services),
      },
    },
    scanScreen: { ...switches, session: services.session, settings: services.settings },
    learn: {
      ...switches,
      session: services.session,
      settings: services.settings,
      speaker: services.speaker,
      haptics: services.haptics,
      progress: services.learnProgress,
      lessons: LESSONS,
      lessonLengths: LESSON_LENGTHS,
    },
  };
}
