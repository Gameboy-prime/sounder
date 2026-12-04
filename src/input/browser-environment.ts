import { createGamepadScheduler } from "./gamepad-scheduler";
import type { VibrationApi } from "./haptics";
import type {
  Clock,
  DocumentTarget,
  EventTarget_,
  GamepadProvider,
  GamepadSnapshot,
  Scheduler,
} from "./types";

export interface BrowserEnvironment {
  clock: Clock;
  scheduler: Scheduler;
  /** Frames for the gamepad poll: none while no gamepad is connected. */
  gamepadScheduler: Scheduler;
  windowTarget: EventTarget_;
  documentTarget: DocumentTarget;
  gamepadEventTarget: EventTarget_;
  gamepadProvider: GamepadProvider;
  /** Null where the device has no Vibration API. */
  vibration: VibrationApi | null;
}

/**
 * Builds the real clock, scheduler, event targets and gamepad provider.
 * This is the only module in `src/input/` that reads browser globals.
 */
export function createBrowserEnvironment(): BrowserEnvironment {
  const clock: Clock = { now: () => performance.now() };

  const scheduler: Scheduler = {
    requestFrame(callback) {
      const id = window.requestAnimationFrame(() => callback());
      return () => window.cancelAnimationFrame(id);
    },
  };

  const windowTarget: EventTarget_ = {
    addEventListener: (type, listener, options) => window.addEventListener(type, listener, options),
    removeEventListener: (type, listener, options) =>
      window.removeEventListener(type, listener, options),
  };

  const documentTarget: DocumentTarget = {
    addEventListener: (type, listener, options) =>
      document.addEventListener(type, listener, options),
    removeEventListener: (type, listener, options) =>
      document.removeEventListener(type, listener, options),
    get visibilityState() {
      return document.visibilityState === "hidden" ? "hidden" : "visible";
    },
  };

  const gamepadProvider: GamepadProvider = () => {
    const snapshots: GamepadSnapshot[] = [];
    for (const pad of navigator.getGamepads()) {
      if (pad === null) continue;
      snapshots.push({
        index: pad.index,
        connected: pad.connected,
        buttons: pad.buttons.map((button) => ({ pressed: button.pressed })),
      });
    }
    return snapshots;
  };

  return {
    clock,
    scheduler,
    gamepadScheduler: createGamepadScheduler({
      frames: scheduler,
      target: windowTarget,
      provider: gamepadProvider,
    }),
    windowTarget,
    documentTarget,
    gamepadEventTarget: windowTarget,
    gamepadProvider,
    vibration: browserVibration(),
  };
}

interface NavigatorWithVibrate {
  vibrate?: (pattern: number) => boolean;
}

/** The browser's Vibration API, or null where the device has none (the Sound group then hides Vibration). */
function browserVibration(): VibrationApi | null {
  if (typeof navigator === "undefined") return null;
  const nav = navigator as NavigatorWithVibrate;
  if (typeof nav.vibrate !== "function") return null;
  return {
    vibrate(ms) {
      try {
        nav.vibrate?.call(nav, ms);
      } catch {
        // A browser may refuse vibration before a user gesture; the screen and sound feedback still show.
      }
    },
  };
}
