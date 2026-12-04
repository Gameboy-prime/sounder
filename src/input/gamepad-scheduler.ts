/**
 * The scheduler the gamepad poll runs on: frames while a gamepad is connected, none otherwise.
 *
 * The gamepad source polls on every frame it is given. Browsers only expose a gamepad after it
 * is connected, and tell the page with `gamepadconnected`, so a page with no gamepad has
 * nothing to poll. Without this wrapper the poll ran 60 times a second for the life of every
 * page, for every operator who has no gamepad, and kept the browser drawing frames while
 * Sounder was idle. With it, an idle page with no gamepad requests no frame at all.
 *
 * The source registers its own `gamepadconnected` listener when it starts, before it asks for
 * its first frame, so the baseline of buttons held at connection is taken before the first
 * poll. Plain TypeScript with injected frames, event target and provider.
 */

import type { EventTarget_, GamepadProvider, Scheduler } from "./types";

export interface GamepadSchedulerDeps {
  /** The page's frame scheduler. */
  readonly frames: Scheduler;
  /** Where `gamepadconnected` is dispatched. */
  readonly target: EventTarget_;
  readonly provider: GamepadProvider;
}

function gamepadConnected(provider: GamepadProvider): boolean {
  try {
    return provider().some((snapshot) => snapshot.connected);
  } catch {
    // Some browsers throw outside a secure context; no gamepad can be read, so none is polled.
    return false;
  }
}

export function createGamepadScheduler({
  frames,
  target,
  provider,
}: GamepadSchedulerDeps): Scheduler {
  return {
    requestFrame(callback) {
      if (gamepadConnected(provider)) return frames.requestFrame(callback);
      let cancelFrame: (() => void) | null = null;
      const onConnected = (): void => {
        target.removeEventListener("gamepadconnected", onConnected);
        cancelFrame = frames.requestFrame(callback);
      };
      target.addEventListener("gamepadconnected", onConnected);
      return () => {
        target.removeEventListener("gamepadconnected", onConnected);
        cancelFrame?.();
        cancelFrame = null;
      };
    },
  };
}
