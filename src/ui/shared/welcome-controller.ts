/**
 * Welcome controller: plays the demonstration and waits for the first press.
 *
 * Switch path (one-switch.md): any press of any switch wakes the app, whatever its length. The
 * down stops the demonstration and gives the press its usual feedback; the up reports the
 * wake, and the App shell then shows the tour (a new device) or Compose (a returning one). The
 * wake press is never keyed. There is nothing to scan on this screen.
 *
 * Frames run only while the demonstration plays: they stop at the first press, and they never
 * run under reduced motion, where the demonstration is one still, complete frame. The scene
 * makes no sound and no speech of its own; the controller is given a sound service only for the
 * press feedback every screen gives.
 *
 * Plain TypeScript on the shared press, emitter and timeline helpers; `useWelcomeController`
 * wraps it for React.
 */

import type { SwitchSource } from "../../input";
import { createDemoTimeline } from "./demo-timeline";
import type { SceneFrame, Timeline } from "./demo-timeline";
import { createEmitter } from "./emitter";
import { createSwitchPresses } from "./switch-presses";
import type { SwitchPressesDeps } from "./switch-presses";

export interface WelcomeControllerDeps extends SwitchPressesDeps {
  /** Read when the demonstration starts and on every frame. */
  readonly reducedMotion: () => boolean;
}

export interface WelcomeSnapshot {
  /** The demonstration as drawn now. */
  readonly frame: SceneFrame;
  /** True while the demonstration is moving. */
  readonly playing: boolean;
  readonly activeSource: SwitchSource | null;
  /** When the switch went down, or null while it is up. */
  readonly pressStartedAt: number | null;
}

export interface WelcomeController {
  getSnapshot(): WelcomeSnapshot;
  subscribe(listener: () => void): () => void;
  start(): void;
  stop(): void;
  /** The wake press ended. */
  onWake(listener: () => void): () => void;
}

export function createWelcomeController(
  deps: WelcomeControllerDeps,
  timeline: Timeline = createDemoTimeline(),
): WelcomeController {
  const changes = createEmitter();
  const wakes = createEmitter();
  let startedAt = deps.clock.now();
  let stopped = false;
  let frame: SceneFrame = deps.reducedMotion() ? timeline.completedFrame : timeline.frameAt(0);
  let snapshot: WelcomeSnapshot = {
    frame,
    playing: !deps.reducedMotion(),
    activeSource: deps.hub.getFirstSource(),
    pressStartedAt: null,
  };

  const playing = () => !stopped && !deps.reducedMotion();

  const presses = createSwitchPresses(deps, {
    onDown() {
      // The first press ends the demonstration where it is; it never starts again here.
      stopped = true;
      rebuild();
    },
    onPress: () => wakes.emit(),
    onFrame(now) {
      if (playing()) frame = timeline.frameAt(now - startedAt);
    },
    wantsFrames: playing,
    onInterrupt() {
      stopped = true;
    },
    changed: rebuild,
  });

  function rebuild(): void {
    const next: WelcomeSnapshot = {
      frame,
      playing: playing(),
      activeSource: presses.activeSource(),
      pressStartedAt: presses.pressStartedAt(),
    };
    // A new snapshot only when something drawn changed, so a frame that shows the same picture
    // costs no render.
    if (
      snapshot.frame === next.frame &&
      snapshot.playing === next.playing &&
      snapshot.activeSource === next.activeSource &&
      snapshot.pressStartedAt === next.pressStartedAt
    ) {
      return;
    }
    snapshot = next;
    changes.emit();
  }

  return {
    getSnapshot: () => snapshot,
    subscribe: changes.subscribe,
    start() {
      startedAt = deps.clock.now();
      stopped = false;
      frame = deps.reducedMotion() ? timeline.completedFrame : timeline.frameAt(0);
      presses.start();
      rebuild();
      presses.schedule();
    },
    stop: () => presses.stop(),
    onWake: wakes.subscribe,
  };
}
