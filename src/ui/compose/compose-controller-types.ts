/**
 * The Compose controller's dependencies, snapshot and interface, kept apart from the wiring
 * so the screen, the hook and the tests can read them without the implementation.
 */

import type { ComposerState, Session } from "../../compose";
import type { EffectiveTiming, Element } from "../../engine";
import type { Clock, Haptics, Scheduler, SwitchSource } from "../../input";
import type { HintStore, Settings, SettingsStore } from "../../state";
import type { SoundService, Speaker } from "../../speech";
import type { LiveAnnouncement } from "../shared/announce";
import type { PressControlSource } from "../shared/keyboard-detection";
import type { ComposeHub, ScreenHub } from "../shared/screen-hub";
import type { WallClock } from "../shared/wall-clock";
import type { MenuItem, NavigationTarget } from "./menu-registry";
import type { MenuView } from "./menu-nav";
import type { SuggestionService, WordListStatus } from "./suggestion-service";
import type { SuggestionView } from "./suggestion-view";

export interface ComposeSnapshot {
  readonly composer: ComposerState;
  /** The elements keyed since the last committed letter. */
  readonly sequence: readonly Element[];
  readonly activeSource: SwitchSource | null;
  readonly timing: EffectiveTiming;
  /** Clock time at the last frame. Only moves while a press is down or something is pending. */
  readonly now: number;
  /** When the switch went down, or null while it is up. */
  readonly pressStartedAt: number | null;
  /** When the letter pause started (the last "up"), or null when no letter is waiting. */
  readonly letterPauseStartedAt: number | null;
  readonly menu: MenuView;
  readonly speechUnavailable: boolean;
  readonly announcement: LiveAnnouncement;
  /** Stays true until the next press. */
  readonly nothingToSay: boolean;
  readonly settings: Settings;
  /** The current suggestions, labelled with what one accept would add. */
  readonly suggestions: readonly SuggestionView[];
  /** "off" when no suggestion service is wired. */
  readonly wordListStatus: WordListStatus | "off";
  /** "learned-cleared" until the next press. */
  readonly notice: "learned-cleared" | null;
  /** The first-session hint for the status line, or null. */
  readonly hint: string | null;
  /** What a screen reader hears when a hint starts to show: once, in its own live region. */
  readonly hintAnnouncement: LiveAnnouncement;
  /** True while a first-session hint may still show, so the status line keeps room for it. */
  readonly hintsPending: boolean;
  /**
   * The message just spoken, for the paper slip. `id` counts spoken messages, so the same text
   * said twice in a row is still a new slip. Cleared when the slip ends or on the next press.
   */
  readonly lastSpoken: { readonly text: string; readonly id: number } | null;
}

export interface ComposeControllerDeps {
  /**
   * The hub. When it has `onInterrupt` (a ScreenHub from the alarm controller), the controller
   * listens for interrupts while started; the plain fake hub in tests still fits.
   */
  hub: ComposeHub & Partial<Pick<ScreenHub, "onInterrupt">>;
  clock: Clock;
  wallClock: WallClock;
  scheduler: Scheduler;
  speaker: Speaker;
  sound: SoundService;
  settings: SettingsStore;
  menuRegistry: readonly MenuItem[];
  /**
   * The page's session: the message, the conversation log and the per-source timing and
   * adaptive state live here, so they survive this controller. The keyer, the menu and the
   * press stay in the controller.
   */
  session: Session;
  /** Absent means no suggestions: the menu and the announcements carry none. */
  suggestions?: SuggestionService;
  /**
   * Extra items read each time the menu opens, for items that come and go (the Update
   * item). Absent or empty means the menu is exactly the registry plus suggestions.
   */
  dynamicMenuItems?: () => readonly MenuItem[];
  /** A short vibration on each committed letter. */
  haptics?: Pick<Haptics, "letterPulse">;
  /** Which first-session hints are done. Absent means no hints are taught. */
  hints?: Pick<HintStore, "get" | "markDone">;
  /** Names what the operator presses, for the hints. Absent means the space bar. */
  pressControl?: PressControlSource;
}

export interface ComposeController {
  getSnapshot(): ComposeSnapshot;
  subscribe(listener: () => void): () => void;
  /** Subscribes to the hub and starts it. Returns nothing; call `stop` to undo. */
  start(): void;
  stop(): void;
  /** The paper slip has finished: stop showing it. */
  clearSpoken(): void;
  /** Alarm requests: keyed SOS and the Alarm menu item. */
  onAlarm(listener: () => void): () => void;
  /**
   * Navigation requests from the menu (the Phrases item). Fired after the "item chosen" cue
   * has played and the menu has closed.
   */
  onNavigate(listener: (target: NavigationTarget) => void): () => void;
}
