/**
 * The Compose controller rig for controller and component tests. Never imported by production
 * code.
 */

import { expect } from "vitest";
import { createFakeSpeaker } from "../../speech";
import type { FakeSpeaker } from "../../speech";
import { createFakeSound } from "../../speech/test-helpers";
import type { SoundCalls } from "../../speech/test-helpers";
import { createSettingsStore } from "../../state";
import type { HintStore, VocabularyStore } from "../../state";
import { memoryStorage } from "../../state/test-helpers";
import { BLOCKLIST, BUILT_IN_SHORTHAND } from "../../data";
import { defaultTimingConfig, encode } from "../../engine";
import type { SwitchId, SwitchSource } from "../../input";
import { createSession } from "../../compose";
import type { Session } from "../../compose";
import {
  createFakeClock,
  createFakeHub,
  createFakeScheduler,
  createFakeWallClock,
  createTestVocabularyStore,
} from "../shared/test-helpers";
import type { FakeClock, FakeHub, FakeScheduler, FakeWallClock } from "../shared/test-helpers";
import { createComposeController } from "./compose-controller";
import type { ComposeController, ComposeControllerDeps } from "./compose-controller-types";
import { buildMenuItems, coreMenuItems, vocabularyMenuItems } from "./menu-registry";
import type { MenuItem } from "./menu-registry";
import { createSuggestionService } from "./suggestion-service";
import type { SuggestionService } from "./suggestion-service";

export interface Rig {
  controller: ComposeController;
  /** The deps the controller was built with, so a test can build another controller on them. */
  deps: ComposeControllerDeps;
  /** The session state the controller reads and writes. */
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

const RIG_WORD_LIST = [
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
  /** Passed to the controller as `dynamicMenuItems` (the Update item). */
  dynamicMenuItems?: () => readonly MenuItem[];
  /** The first-session hint store. Absent means no hints are taught. */
  hints?: HintStore;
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
    const suggestionOptions = options.suggestions === true ? {} : options.suggestions;
    vocabulary = createTestVocabularyStore();
    suggestions = createSuggestionService({
      vocabulary,
      builtInShorthand: BUILT_IN_SHORTHAND,
      blocklist: BLOCKLIST,
      loadWordList:
        suggestionOptions.loadWordList ??
        (() => Promise.resolve(suggestionOptions.wordList ?? RIG_WORD_LIST)),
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
    ...(options?.hints ? { hints: options.hints } : {}),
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
    press(holdMs, options) {
      const source = options?.source ?? "keyboard";
      const switchId = options?.switchId ?? "primary";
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

const UNIT_MS = defaultTimingConfig("keyboard").unitMs;

/** A dot while keying, and "next" in the menu, at the default timing. */
export const TAP_MS = 100;
/** A dash while keying, and "choose" in the menu: over the 2-unit threshold, under the long hold. */
export const HOLD_MS = 600;
/** Over the 7-unit long hold: opens the menu, or goes back in it. */
export const LONG_HOLD_MS = 2000;
/** Just over the 4-unit letter pause, so a waiting letter commits. */
export const LETTER_PAUSE_MS = 4 * UNIT_MS + 50;
/** Just over the 9-unit word pause, so an armed space is added. */
export const WORD_PAUSE_MS = 9 * UNIT_MS + 200;

/** How one element is pressed and how long the switch rests after it. */
export interface KeyingRhythm {
  readonly dotMs: number;
  readonly dashMs: number;
  readonly gapMs: number;
}

/** Quick presses with short gaps, the rhythm most keying tests use. */
const QUICK_RHYTHM: KeyingRhythm = { dotMs: TAP_MS, dashMs: HOLD_MS, gapMs: 100 };
/**
 * Ideal presses at the default unit, so adaptation keeps the letter pause below the word pause
 * and keying a letter never adds a space.
 */
export const IDEAL_RHYTHM: KeyingRhythm = {
  dotMs: UNIT_MS,
  dashMs: 3 * UNIT_MS,
  gapMs: UNIT_MS,
};

/** Command codes, which are not text, so they are keyed by their elements. */
export const COMMAND_CODE = {
  speak: ".-.-.",
  deleteLetter: ".-.-",
  alarm: "...---...",
} as const;

/** Keys a code of dots and dashes ("...."), without waiting for it to commit. */
export function keyCode(rig: Rig, code: string, rhythm: KeyingRhythm = QUICK_RHYTHM): void {
  for (const mark of code) {
    rig.press(mark === "." ? rhythm.dotMs : rhythm.dashMs);
    rig.settle(rhythm.gapMs);
  }
}

/** Keys a code and waits for the letter pause, so it commits. */
export function keyLetterCode(rig: Rig, code: string, rhythm: KeyingRhythm = QUICK_RHYTHM): void {
  keyCode(rig, code, rhythm);
  rig.settle(LETTER_PAUSE_MS);
}

/** The dots and dashes of one letter, from the engine's own code table (Morse has no case). */
export function codeOf(letter: string): string {
  const [code = []] = encode(letter.toUpperCase());
  return code.map((element) => (element === "dot" ? "." : "-")).join("");
}

/** Keys each letter of `text`, letting each commit before the next. */
export function keyText(rig: Rig, text: string, rhythm: KeyingRhythm = QUICK_RHYTHM): void {
  for (const letter of text) keyLetterCode(rig, codeOf(letter), rhythm);
}

/** The labels of the menu as the screen shows them. */
export function menuLabels(rig: Rig): string[] {
  return rig.controller.getSnapshot().menu.items.map((item) => item.label);
}

/** The label of the highlighted menu item. */
export function highlightedLabel(rig: Rig): string | undefined {
  return menuLabels(rig)[rig.controller.getSnapshot().menu.index];
}

/** Taps through the open menu until `label` is highlighted, and fails if it never is. */
export function scanTo(rig: Rig, label: string, tapMs: number = TAP_MS): void {
  for (let i = 0; i < 12 && highlightedLabel(rig) !== label; i++) rig.press(tapMs);
  expect(highlightedLabel(rig)).toBe(label);
}
