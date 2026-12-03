/**
 * Fakes for the Phrases_Controller and Phrases_Screen tests. Never imported by production code.
 */

import { createSession } from "../../compose";
import type { Session } from "../../compose";
import type { SwitchId, SwitchSource } from "../../input";
import { createFakeSpeaker } from "../../speech";
import type { FakeSpeaker } from "../../speech";
import { createFakeSound } from "../../speech/test-helpers";
import type { SoundCalls } from "../../speech/test-helpers";
import { createSettingsStore, createPhrasesStore } from "../../state";
import type { PhraseList, PhrasesStore } from "../../state";
import { memoryStorage } from "../../state/test-helpers";
import {
  createFakeClock,
  createFakeHub,
  createFakeScheduler,
  createFakeWallClock,
} from "../compose/test-helpers";
import type { FakeClock, FakeHub, FakeScheduler, FakeWallClock } from "../compose/test-helpers";
import { createPhrasesController } from "./phrases-controller";
import type { PhrasesController, PhrasesControllerDeps } from "./phrases-controller";

/** The fake hub with the ScreenHub's `onInterrupt`, and a way to fire it. */
export interface FakeScreenHub extends FakeHub {
  onInterrupt(listener: () => void): () => void;
  interrupt(): void;
}

export function createFakeScreenHub(): FakeScreenHub {
  const base = createFakeHub();
  const interrupts = new Set<() => void>();
  return Object.assign(base, {
    onInterrupt(listener: () => void) {
      interrupts.add(listener);
      return () => void interrupts.delete(listener);
    },
    interrupt() {
      for (const listener of [...interrupts]) listener();
    },
  });
}

export interface PhrasesRig {
  controller: PhrasesController;
  deps: PhrasesControllerDeps;
  hub: FakeScreenHub;
  clock: FakeClock;
  wallClock: FakeWallClock;
  scheduler: FakeScheduler;
  speaker: FakeSpeaker;
  sound: SoundCalls;
  settings: ReturnType<typeof createSettingsStore>;
  session: Session;
  phrases: PhrasesStore;
  /** Durations that classify as tap, hold and long hold with the session's keyboard timing. */
  readonly ms: { readonly tap: number; readonly hold: number; readonly longHold: number };
  press(holdMs: number, options?: { source?: SwitchSource; switchId?: SwitchId }): void;
  tap(): void;
  hold(): void;
  longHold(): void;
  /** Labels of the current scan items. */
  labels(): string[];
  /** Label of the highlighted item. */
  highlighted(): string | undefined;
}

export function createPhrasesRig(options?: {
  speechAvailable?: boolean;
  message?: string;
  phrases?: PhraseList;
  storage?: Storage | null;
  session?: Session;
  start?: boolean;
}): PhrasesRig {
  const hub = createFakeScreenHub();
  const clock = createFakeClock(1000);
  const wallClock = createFakeWallClock();
  const scheduler = createFakeScheduler();
  const speaker = createFakeSpeaker({ available: options?.speechAvailable ?? true });
  const sound = createFakeSound();
  const settings = createSettingsStore(memoryStorage());
  const session = options?.session ?? createSession();
  if (options?.message !== undefined) {
    session.setComposer({ ...session.getComposer(), message: options.message });
  }
  const phrases = createPhrasesStore(
    options?.storage === undefined ? memoryStorage() : options.storage,
  );
  if (options?.phrases) {
    // Seed through the store's own operations so the list stays valid.
    while (phrases.getPhrases().length > 0) phrases.remove(0);
    for (const text of options.phrases) phrases.add(text);
  }
  const deps: PhrasesControllerDeps = {
    hub,
    clock,
    wallClock,
    scheduler,
    speaker,
    sound,
    settings,
    session,
    phrases,
  };
  const controller = createPhrasesController(deps);
  if (options?.start ?? true) controller.start();

  const timing = session.effective("keyboard");
  const ms = {
    tap: Math.max(timing.minimumPressMs + 20, Math.round(timing.dotDashThresholdMs / 2)),
    hold: Math.round((timing.dotDashThresholdMs + timing.longHoldThresholdMs) / 2),
    longHold: timing.longHoldThresholdMs + 200,
  };

  function press(holdMs: number, opts?: { source?: SwitchSource; switchId?: SwitchId }): void {
    const source = opts?.source ?? "keyboard";
    const switchId = opts?.switchId ?? "primary";
    const downAt = clock.now();
    hub.emit({ type: "down", switchId, source, timestamp: downAt });
    clock.set(downAt + holdMs);
    hub.emit({ type: "up", switchId, source, timestamp: downAt + holdMs });
    clock.set(downAt + holdMs + 300);
  }

  return {
    controller,
    deps,
    hub,
    clock,
    wallClock,
    scheduler,
    speaker,
    sound,
    settings,
    session,
    phrases,
    ms,
    press,
    tap: () => press(ms.tap),
    hold: () => press(ms.hold),
    longHold: () => press(ms.longHold),
    labels: () => controller.getSnapshot().items.map((item) => item.label),
    highlighted: () => {
      const s = controller.getSnapshot();
      return s.items[s.view.index]?.label;
    },
  };
}
