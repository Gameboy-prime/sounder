/**
 * Fakes for controller and component tests. Never imported by production code.
 */

import { createFakeSpeaker } from "../../speech";
import type { FakeSpeaker } from "../../speech";
import { createFakeSound } from "../../speech/test-helpers";
import type { SoundCalls } from "../../speech/test-helpers";
import { createSettingsStore, createVocabularyStore } from "../../state";
import type { VocabularyStore } from "../../state";
import { BLOCKLIST, BUILT_IN_SHORTHAND } from "../../data";
import type { Clock, Scheduler, SwitchEvent, SwitchId, SwitchSource } from "../../input";
import { createSession } from "../../compose";
import type { Session } from "../../compose";
import { createComposeController } from "./compose-controller";
import type {
  ComposeController,
  ComposeControllerDeps,
  ComposeHub,
  WallClock,
} from "./compose-controller";
import { buildMenuItems, coreMenuItems, vocabularyMenuItems } from "./menu-registry";
import type { MenuItem } from "./menu-registry";
import { createSuggestionService } from "./suggestion-service";
import type { SuggestionService } from "./suggestion-service";

// The fake Sound_Service moved to src/speech/test-helpers.ts; re-exported so existing tests keep working.
export { createFakeSound } from "../../speech/test-helpers";
export type { SoundCalls } from "../../speech/test-helpers";

export function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (key) => data.get(key) ?? null,
    key: (index) => [...data.keys()][index] ?? null,
    removeItem: (key) => void data.delete(key),
    setItem: (key, value) => void data.set(key, value),
  };
}

export interface FakeHub extends ComposeHub {
  emit(event: SwitchEvent): void;
  readonly started: boolean;
  readonly stopCount: number;
  readonly modes: string[];
}

export function createFakeHub(): FakeHub {
  const sinks = new Set<(event: SwitchEvent) => void>();
  const modes: string[] = [];
  let started = false;
  let stopCount = 0;
  return {
    subscribe(sink) {
      sinks.add(sink);
      return () => void sinks.delete(sink);
    },
    start() {
      started = true;
    },
    stop() {
      started = false;
      stopCount++;
    },
    setSwitchingMode(mode) {
      modes.push(mode);
    },
    getFirstSource: () => null,
    emit(event) {
      for (const sink of [...sinks]) sink(event);
    },
    get started() {
      return started;
    },
    get stopCount() {
      return stopCount;
    },
    modes,
  };
}

export interface FakeClock extends Clock {
  set(ms: number): void;
}

export function createFakeClock(start = 0): FakeClock {
  let t = start;
  return { now: () => t, set: (ms) => void (t = ms) };
}

export interface FakeWallClock extends WallClock {
  set(epochMs: number): void;
}

/** A wall clock fixed at 2026-12-03 09:41 UTC unless moved. */
export function createFakeWallClock(start = Date.UTC(2026, 11, 3, 9, 41)): FakeWallClock {
  let t = start;
  return { now: () => t, set: (ms) => void (t = ms) };
}

export interface FakeScheduler extends Scheduler {
  readonly pending: number;
  readonly requested: number;
  runFrame(): void;
}

export function createFakeScheduler(): FakeScheduler {
  let queue: (() => void)[] = [];
  let requested = 0;
  return {
    requestFrame(callback) {
      requested++;
      queue.push(callback);
      return () => {
        queue = queue.filter((c) => c !== callback);
      };
    },
    runFrame() {
      const run = queue;
      queue = [];
      for (const callback of run) callback();
    },
    get pending() {
      return queue.length;
    },
    get requested() {
      return requested;
    },
  };
}

export interface Rig {
  controller: ComposeController;
  /** The deps the controller was built with, so a test can build another controller on them. */
  deps: ComposeControllerDeps;
  /** The Session_State the controller reads and writes. */
  session: Session;
  hub: FakeHub;
  clock: FakeClock;
  wallClock: FakeWallClock;
  scheduler: FakeScheduler;
  speaker: FakeSpeaker;
  sound: SoundCalls;
  settings: ReturnType<typeof createSettingsStore>;
  /** Present when the rig was built with suggestions. */
  vocabulary?: VocabularyStore;
  suggestions?: SuggestionService;
  /** Presses and releases the switch, holding for `holdMs`, then moves the clock to the release. */
  press(holdMs: number, options?: { source?: SwitchSource; switchId?: SwitchId }): void;
  /** Advances the clock and runs frames until nothing is pending (or 500 frames). */
  settle(ms: number): void;
  menuItems: readonly MenuItem[];
}

export interface SuggestionRigOptions {
  /** Word list text the fake loader resolves with. Default: a short list. */
  readonly wordList?: string;
  /** Replaces the loader entirely (for pending or failing loads). */
  readonly loadWordList?: () => Promise<string>;
}

export const RIG_WORD_LIST = [
  "the",
  "water",
  "want",
  "was",
  "need",
  "nurse",
  "now",
  "help",
  "hello",
  "thank",
  "you",
].join("\n");

export function createRig(options?: {
  menuRegistry?: readonly MenuItem[];
  speechAvailable?: boolean;
  suggestions?: SuggestionRigOptions | true;
  /** The Session to build the controller on. Default: a new session. */
  session?: Session;
  /** Passed to the controller as `dynamicMenuItems` (the Update_Item). */
  dynamicMenuItems?: () => readonly MenuItem[];
}): Rig {
  const hub = createFakeHub();
  const clock = createFakeClock(1000);
  const wallClock = createFakeWallClock();
  const scheduler = createFakeScheduler();
  const speaker = createFakeSpeaker({ available: options?.speechAvailable ?? true });
  const sound = createFakeSound();
  const settings = createSettingsStore(memoryStorage());
  let vocabulary: VocabularyStore | undefined;
  let suggestions: SuggestionService | undefined;
  if (options?.suggestions) {
    const opts = options.suggestions === true ? {} : options.suggestions;
    vocabulary = createVocabularyStore(memoryStorage());
    suggestions = createSuggestionService({
      vocabulary,
      builtInShorthand: BUILT_IN_SHORTHAND,
      blocklist: BLOCKLIST,
      loadWordList: opts.loadWordList ?? (() => Promise.resolve(opts.wordList ?? RIG_WORD_LIST)),
      scheduler,
    });
  }
  const menuRegistry =
    options?.menuRegistry ??
    (suggestions ? [...coreMenuItems, ...vocabularyMenuItems] : coreMenuItems);
  const session = options?.session ?? createSession();
  const deps: ComposeControllerDeps = {
    hub,
    clock,
    wallClock,
    scheduler,
    speaker,
    sound,
    settings,
    menuRegistry,
    session,
    ...(suggestions ? { suggestions } : {}),
    ...(options?.dynamicMenuItems ? { dynamicMenuItems: options.dynamicMenuItems } : {}),
  };
  const controller = createComposeController(deps);
  controller.start();
  return {
    controller,
    deps,
    session,
    hub,
    clock,
    wallClock,
    scheduler,
    speaker,
    sound,
    settings,
    ...(vocabulary ? { vocabulary } : {}),
    ...(suggestions ? { suggestions } : {}),
    menuItems: buildMenuItems(menuRegistry),
    press(holdMs, opts) {
      const source = opts?.source ?? "keyboard";
      const switchId = opts?.switchId ?? "primary";
      const downAt = clock.now();
      hub.emit({ type: "down", switchId, source, timestamp: downAt });
      clock.set(downAt + holdMs);
      hub.emit({ type: "up", switchId, source, timestamp: downAt + holdMs });
    },
    settle(ms) {
      const target = clock.now() + ms;
      clock.set(target);
      for (let i = 0; i < 500 && scheduler.pending > 0; i++) scheduler.runFrame();
    },
  };
}
