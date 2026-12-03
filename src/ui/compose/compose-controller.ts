/**
 * Compose controller: connects the switch hub to the keyer, the composer, the speaker and
 * the sound service, and exposes one immutable snapshot for the screen to render.
 *
 * Plain TypeScript with injected hub, clock, scheduler, speaker, sound and settings, so it
 * can be tested on virtual time. `useComposeController` wraps it for React.
 *
 * Switch path (one-switch.md):
 *   - Menu closed: presses key Morse through the keyer. A long hold opens the menu.
 *   - Menu open: the same press, classified with the same thresholds, drives the scan list:
 *     tap moves to the next item, hold chooses, long hold closes (or cancels a confirmation).
 *
 * The keyer is ticked on animation frames only while something is pending or a press is
 * down. When nothing is pending, no frame is requested and the app is idle.
 */

import { composerReduce } from "../../compose";
import type { ComposerEvent, ComposerState, Session } from "../../compose";
import { classifyPress, initialKeyerState, keyerReduce, scanReduce } from "../../engine";
import type {
  CommandCode,
  EffectiveTiming,
  Element,
  KeyerEvent,
  KeyerOutput,
  KeyerState,
  ScanState,
} from "../../engine";
import type { Clock, Haptics, Scheduler, SwitchEvent, SwitchSource } from "../../input";
import type { ComposeHub, ScreenHub } from "../shared/screen-hub";
import type { Settings, SettingsStore } from "../../state";
import type { SoundService, Speaker } from "../../speech";
import { buildMenuItems, suggestionMenuItems } from "./menu-registry";
import type { ComposeControllerActions, MenuItem, NavigationTarget } from "./menu-registry";
import { suggestionAnnouncement } from "./suggestion-announce";
import type { SuggestionService, WordListStatus } from "./suggestion-service";
import { suggestionViews } from "./suggestion-view";
import type { SuggestionView } from "./suggestion-view";

export type { SuggestionView } from "./suggestion-view";

export interface MenuItemView {
  readonly id: string;
  readonly label: string;
  /** Accessible name when it differs from the visible label. */
  readonly spokenLabel?: string;
  readonly commandHint?: CommandCode;
}

export interface MenuView {
  readonly open: boolean;
  readonly title: string;
  readonly items: readonly MenuItemView[];
  readonly index: number;
  readonly confirming: boolean;
  /** True while a submenu (More) is shown in place of the top list. */
  readonly submenu: boolean;
}

export interface Announcement {
  /** Changes with every announcement so a repeated text is announced again. */
  readonly id: number;
  readonly text: string;
}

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
  readonly announcement: Announcement;
  /** Stays true until the next press. */
  readonly nothingToSay: boolean;
  readonly settings: Settings;
  /** The current suggestions, labelled with what one accept would add. */
  readonly suggestions: readonly SuggestionView[];
  /** "off" when no suggestion service is wired. */
  readonly wordListStatus: WordListStatus | "off";
  /** "learned-cleared" until the next press (Requirement 7.5). */
  readonly notice: "learned-cleared" | null;
}

// The hub types live in src/ui/shared/screen-hub.ts; ComposeHub is re-exported for existing importers.
export type { ComposeHub, ScreenHub } from "../shared/screen-hub";

export interface WallClock {
  /** Time of day as epoch milliseconds. Used only to label log entries. */
  now(): number;
}

export interface ComposeControllerDeps {
  /**
   * The hub. When it has `onInterrupt` (a ScreenHub from the Alarm_Controller), the controller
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
   * The page's Session_State: the Message, the Conversation_Log and the per-source timing and
   * adaptive state live here, so they survive this controller. The Keyer, the menu and the
   * press stay in the controller.
   */
  session: Session;
  /** Optional: absent means no suggestions, exactly as before this feature. */
  suggestions?: SuggestionService;
  /**
   * Optional: extra items read each time the menu opens, for items that come and go (the
   * Update_Item). Absent or empty means the menu is exactly the registry plus suggestions.
   */
  dynamicMenuItems?: () => readonly MenuItem[];
  /** Optional: a short vibration on each committed letter (settings-and-learn Requirement 18.5). */
  haptics?: Pick<Haptics, "letterPulse">;
}

export interface ComposeController {
  getSnapshot(): ComposeSnapshot;
  subscribe(listener: () => void): () => void;
  /** Subscribes to the hub and starts it. Returns nothing; call `stop` to undo. */
  start(): void;
  stop(): void;
  /** Alarm requests: keyed SOS and the Alarm menu item. */
  onAlarm(listener: () => void): () => void;
  /**
   * Navigation requests from the menu (the Phrases item). Fired after the "item chosen" cue
   * has played and the menu has closed.
   */
  onNavigate(listener: (target: NavigationTarget) => void): () => void;
}

/** The screens a menu item may ask the App to show. */
export type { NavigationTarget } from "./menu-registry";

interface Press {
  readonly source: SwitchSource;
  readonly mode: "keyer" | "menu";
  readonly downAt: number;
  readonly switchId: SwitchEvent["switchId"];
}

const COMMAND_ANNOUNCEMENT: Readonly<Record<CommandCode, string>> = {
  "cmd:space": "Space",
  "cmd:delete-char": "Deleted a letter",
  "cmd:delete-word": "Deleted a word",
  "cmd:speak": "Speak",
  "cmd:alarm": "Alarm",
};

/** Every submenu ends with Back, which returns to the top list (one-switch.md rule 3). */
const SUBMENU_BACK: MenuItemView = { id: "submenu-back", label: "Back" };

export function createComposeController(deps: ComposeControllerDeps): ComposeController {
  const { hub, clock, wallClock, scheduler, speaker, sound, settings, session } = deps;
  const suggestions = deps.suggestions;
  const baseItems = buildMenuItems(deps.menuRegistry);
  // Frozen when the menu opens, so suggestion items cannot change under the operator.
  let items = baseItems;

  let keyerOptions = keyerOptionsFor(settings.getSettings().keyingMode);
  // A new controller always starts from an initial Keyer state, whatever the session holds.
  let keyer: KeyerState = initialKeyerState(keyerOptions);
  let press: Press | null = null;
  let activeSource: SwitchSource | null = hub.getFirstSource();
  let menuOpen = false;
  let scan: ScanState = { listLength: items.length, index: 0 };
  let confirming: MenuItem | null = null;
  /** The item whose submenu is shown (More), or null on the top list. */
  let submenu: MenuItem | null = null;
  let savedIndex = 0;
  let nothingToSay = false;
  let notice: ComposeSnapshot["notice"] = null;
  /** Spoken labels of the suggestion list last announced (or last seen at a trigger). */
  let suggestionKey = "";
  /** Replaces the usual "<item>. Menu closed." after a menu choice, when set by the action. */
  let choiceAnnouncement: string | null = null;
  let viewMemo: {
    message: string;
    list: readonly unknown[];
    views: readonly SuggestionView[];
  } | null = null;
  let announcement: Announcement = { id: 0, text: "" };
  let now = clock.now();
  let frameCancel: (() => void) | null = null;
  let started = false;
  let appliedKeyingMode = settings.getSettings().keyingMode;
  let unsubscribers: (() => void)[] = [];
  const listeners = new Set<() => void>();
  const alarmListeners = new Set<() => void>();
  const navigateListeners = new Set<(target: NavigationTarget) => void>();
  /** Set by the Phrases item's action; fired by finishChoice once the menu has closed. */
  let pendingNavigation: NavigationTarget | null = null;
  let snapshot: ComposeSnapshot;

  function keyerOptionsFor(mode: Settings["keyingMode"]) {
    return mode === "two-switch" ? { twoSwitch: true, dotSwitchId: "dot" } : undefined;
  }

  /** The Composer_State, read from the session each time so another screen's changes are seen. */
  function composer(): ComposerState {
    return session.getComposer();
  }

  function announce(text: string): void {
    announcement = { id: announcement.id + 1, text };
  }

  /** The current suggestions for the composer's message. The service memoises the engine call. */
  function currentSuggestions(): readonly SuggestionView[] {
    if (!suggestions) return [];
    const message = composer().message;
    const list = suggestions.compute(message);
    if (viewMemo && viewMemo.message === message && viewMemo.list === list) return viewMemo.views;
    const views = suggestionViews(message, list);
    viewMemo = { message, list, views };
    return views;
  }

  /**
   * After a batch that changed the message, announce the new suggestions once. The text joins
   * this batch's announcement (the letter first) in one live-region update.
   */
  function announceSuggestions(announcementIdBefore: number): void {
    if (!suggestions) return;
    const result = suggestionAnnouncement(suggestionKey, currentSuggestions());
    suggestionKey = result.key;
    if (result.text === null) return;
    if (announcement.id !== announcementIdBefore && announcement.text !== "") {
      announcement = {
        id: announcement.id,
        text: `${announcement.text.replace(/\.$/, "")}. ${result.text}`,
      };
    } else {
      announce(result.text);
    }
  }

  function menuItemView(item: MenuItem): MenuItemView {
    const view: { -readonly [K in keyof MenuItemView]: MenuItemView[K] } = {
      id: item.id,
      label: item.label,
    };
    if (item.spokenLabel !== undefined) view.spokenLabel = item.spokenLabel;
    if (item.commandHint !== undefined) view.commandHint = item.commandHint;
    return view;
  }

  /** The submenu's items, then Back. */
  function submenuItems(parent: MenuItem): readonly MenuItemView[] {
    return [...buildMenuItems(parent.submenu ?? []).map(menuItemView), SUBMENU_BACK];
  }

  function menuView(): MenuView {
    const closed = { open: false, title: "Menu", items: [], index: 0, confirming: false };
    if (!menuOpen) return { ...closed, submenu: false };
    if (confirming) {
      const labels = confirming.confirm;
      return {
        open: true,
        title: `${confirming.label}?`,
        items: [
          { id: "cancel", label: labels?.cancelLabel ?? "Cancel" },
          { id: "confirm", label: labels?.confirmLabel ?? "Confirm" },
        ],
        index: scan.index,
        confirming: true,
        submenu: false,
      };
    }
    if (submenu) {
      return {
        open: true,
        title: submenu.label,
        items: submenuItems(submenu),
        index: scan.index,
        confirming: false,
        submenu: true,
      };
    }
    return {
      open: true,
      title: "Menu",
      items: items.map(menuItemView),
      index: scan.index,
      confirming: false,
      submenu: false,
    };
  }

  function rebuild(): void {
    const source = activeSource ?? "keyboard";
    snapshot = {
      composer: composer(),
      sequence: keyer.sequence,
      activeSource,
      timing: session.effective(source),
      now,
      pressStartedAt: press ? press.downAt : null,
      letterPauseStartedAt: keyer.sequence.length > 0 && press === null ? keyer.lastUpTime : null,
      menu: menuView(),
      speechUnavailable: !speaker.isAvailable(),
      announcement,
      nothingToSay,
      settings: settings.getSettings(),
      suggestions: currentSuggestions(),
      wordListStatus: suggestions ? suggestions.status() : "off",
      notice,
    };
  }

  function emit(): void {
    rebuild();
    for (const listener of [...listeners]) listener();
  }

  // ── composer ────────────────────────────────────────────────────────────

  /** Keyed SOS and the Alarm menu item both end here. */
  function raiseAlarm(): void {
    for (const listener of [...alarmListeners]) listener();
  }

  function handleComposerEvents(events: readonly ComposerEvent[]): void {
    for (const event of events) {
      switch (event.type) {
        case "spoken":
          speaker.speak(event.text);
          announce(`Spoken: ${event.text}`);
          suggestions?.learn(event.text);
          break;
        case "nothing-to-say":
          nothingToSay = true;
          announce("Nothing to say");
          break;
        case "alarm-requested":
          raiseAlarm();
          break;
        case "phrase-spoken":
          // Logged by the Phrases_Controller; Compose neither speaks nor teaches it.
          break;
      }
    }
  }

  function applyToComposer(input: Parameters<typeof composerReduce>[1]): void {
    const result = composerReduce(composer(), input, wallClock.now());
    session.setComposer(result.state);
    handleComposerEvents(result.events);
  }

  const actions: ComposeControllerActions = {
    applyCommand(command) {
      applyToComposer({ type: "menu-command", command, timestamp: clock.now() });
    },
    closeMenu() {
      closeMenu();
    },
    acceptSuggestion(suggestion) {
      const text = suggestion.text.toLowerCase();
      const current = suggestions?.compute(composer().message) ?? [];
      // Stale check: kind, text (case-insensitive) and what the accept replaces must all match.
      const stillFits = current.some(
        (s) =>
          s.kind === suggestion.kind &&
          s.text.toLowerCase() === text &&
          s.replaces === suggestion.replaces,
      );
      if (!stillFits) {
        choiceAnnouncement = "That suggestion no longer fits. Menu closed.";
        return;
      }
      applyToComposer(
        suggestion.replaces
          ? {
              type: "accept-suggestion",
              text: suggestion.text,
              replaces: suggestion.replaces,
              timestamp: clock.now(),
            }
          : { type: "accept-suggestion", text: suggestion.text, timestamp: clock.now() },
      );
    },
    clearLearnedWords() {
      suggestions?.clearLearned();
      notice = "learned-cleared";
      choiceAnnouncement = "Learned words cleared. Menu closed.";
    },
    navigate(target) {
      pendingNavigation = target;
    },
    raiseAlarm() {
      raiseAlarm();
    },
  };

  // ── keyer ───────────────────────────────────────────────────────────────

  function resetKeyer(): void {
    keyer = initialKeyerState(keyerOptions);
  }

  function handleOutputs(outputs: readonly KeyerOutput[]): void {
    for (const output of outputs) {
      if (output.type === "long-hold") {
        openMenu();
        return;
      }
      applyToComposer(output);
      switch (output.type) {
        case "character":
          sound.playLetterCommitted();
          deps.haptics?.letterPulse(output.timestamp);
          announce(`Letter ${output.value}`);
          break;
        case "rejected":
          sound.playRejected();
          announce("Not a letter. Try again.");
          break;
        case "command":
          if (output.value !== "cmd:speak") announce(COMMAND_ANNOUNCEMENT[output.value]);
          sound.playLetterCommitted();
          break;
        case "element":
        case "space":
          break;
      }
    }
  }

  function runKeyer(event: KeyerEvent, source: SwitchSource): void {
    const state = session.timing(source);
    const result = keyerReduce(keyer, event, state.config, state.adaptive);
    keyer = result.state;
    session.setAdaptive(source, result.adaptive);
    const messageBefore = composer().message;
    const announcementBefore = announcement.id;
    // Sound cues play inside handleOutputs, before any suggestion is computed (Requirement 11.4).
    handleOutputs(result.outputs);
    if (!menuOpen && composer().message !== messageBefore) announceSuggestions(announcementBefore);
  }

  // ── menu ────────────────────────────────────────────────────────────────

  function spokenLabelOf(item: MenuItem | undefined): string {
    return item ? (item.spokenLabel ?? item.label) : "";
  }

  function openMenu(): void {
    // The keyer has already committed anything that was pending; start the menu clean.
    resetKeyer();
    menuOpen = true;
    confirming = null;
    // Suggestion items (orders 1 to 3) come before Space, so index 0 is the top suggestion.
    // Dynamic items (the Update_Item) are read here, once per open, so the list stays frozen
    // while the menu is open (offline-and-deploy D12).
    const dynamic = deps.dynamicMenuItems?.() ?? [];
    items =
      suggestions || dynamic.length > 0
        ? buildMenuItems([
            ...deps.menuRegistry,
            ...dynamic,
            ...suggestionMenuItems(currentSuggestions()),
          ])
        : baseItems;
    scan = { listLength: items.length, index: 0 };
    sound.playMenuOpened();
    announce(`Menu open. ${spokenLabelOf(items[0])}`);
  }

  function closeMenu(): void {
    if (!menuOpen) return;
    menuOpen = false;
    confirming = null;
    submenu = null;
    resetKeyer();
    scan = { listLength: items.length, index: 0 };
  }

  function leaveConfirmation(): void {
    confirming = null;
    scan = { listLength: items.length, index: savedIndex };
    announce(`Menu. ${spokenLabelOf(items[savedIndex])}`);
  }

  function openSubmenu(item: MenuItem, index: number): void {
    savedIndex = index;
    submenu = item;
    const list = submenuItems(item);
    scan = { listLength: list.length, index: 0 };
    sound.playItemChosen();
    announce(`${item.label}. ${list[0]?.label ?? ""}`);
  }

  /** Back from a submenu: the top list, with the submenu's item highlighted. */
  function leaveSubmenu(): void {
    submenu = null;
    scan = { listLength: items.length, index: savedIndex };
    announce(`Menu. ${spokenLabelOf(items[savedIndex])}`);
  }

  function menuNext(): void {
    scan = scanReduce(scan, { type: "next" }).state;
    const list = menuView().items;
    const item = list[scan.index];
    announce(item ? (item.spokenLabel ?? item.label) : "");
  }

  function menuChoose(): void {
    const chosen = scanReduce(scan, { type: "choose" }).chosen;
    if (chosen === undefined) return;
    if (confirming) {
      if (chosen === 0) {
        leaveConfirmation();
        return;
      }
      const item = confirming;
      item.action(actions);
      finishChoice(item);
      return;
    }
    if (submenu) {
      const child = buildMenuItems(submenu.submenu ?? [])[chosen];
      if (!child) {
        leaveSubmenu();
        return;
      }
      child.action(actions);
      finishChoice(child);
      return;
    }
    const item = items[chosen];
    if (!item) return;
    if (item.submenu) {
      openSubmenu(item, chosen);
      return;
    }
    if (item.confirm) {
      savedIndex = chosen;
      confirming = item;
      scan = { listLength: 2, index: 0 };
      announce(`${item.label}? Cancel, or ${item.confirm.confirmLabel}.`);
      return;
    }
    item.action(actions);
    finishChoice(item);
  }

  function finishChoice(item: MenuItem): void {
    sound.playItemChosen();
    closeMenu();
    const override = choiceAnnouncement;
    choiceAnnouncement = null;
    if (override !== null) announce(override);
    // Keep a spoken or "nothing to say" announcement; otherwise say what was done.
    else if (item.id !== "speak") announce(`${spokenLabelOf(item)}. Menu closed.`);
    // Last: the cue has played and the menu is closed before another screen is asked for.
    // Publish the closed menu first, so a listener reading the snapshot sees it closed.
    const target = pendingNavigation;
    pendingNavigation = null;
    if (target === null) return;
    emit();
    for (const listener of [...navigateListeners]) listener(target);
  }

  function menuBack(): void {
    if (confirming) {
      leaveConfirmation();
      return;
    }
    if (submenu) {
      leaveSubmenu();
      return;
    }
    closeMenu();
    announce("Menu closed");
  }

  function handleMenuPress(p: Press, upAt: number): void {
    const result = classifyPress(upAt - p.downAt, session.effective(p.source));
    if (result === "ignored") return;
    if (result === "long-hold") {
      menuBack();
      return;
    }
    // In two-switch mode the dot switch is always "tap" and the dash switch always "hold".
    const gesture =
      keyerOptions && p.switchId !== "primary" ? (p.switchId === "dot" ? "dot" : "dash") : result;
    if (gesture === "dot") {
      menuNext();
      return;
    }
    const messageBefore = composer().message;
    const announcementBefore = announcement.id;
    menuChoose();
    if (!menuOpen && composer().message !== messageBefore) announceSuggestions(announcementBefore);
  }

  // ── switch events ───────────────────────────────────────────────────────

  function onSwitch(event: SwitchEvent): void {
    activeSource = event.source;
    now = event.timestamp;
    if (event.type === "down") {
      if (press) return;
      sound.ensureRunning();
      nothingToSay = false;
      notice = null;
      press = {
        source: event.source,
        mode: menuOpen ? "menu" : "keyer",
        downAt: event.timestamp,
        switchId: event.switchId,
      };
      // Feedback first, within the same frame.
      sound.startSidetone();
      sound.playSounderDown();
      emit();
      if (press.mode === "keyer") {
        runKeyer(
          { type: "down", timestamp: event.timestamp, switchId: event.switchId },
          event.source,
        );
      }
      emit();
      schedule();
      return;
    }
    // "up" with no matching "down" seen here (for example the press that left Welcome): ignore.
    if (!press) return;
    const finished = press;
    press = null;
    sound.stopSidetone();
    sound.playSounderUp();
    if (finished.mode === "keyer") {
      runKeyer(
        { type: "up", timestamp: event.timestamp, switchId: event.switchId },
        finished.source,
      );
    } else {
      handleMenuPress(finished, event.timestamp);
    }
    emit();
    schedule();
  }

  // ── frames ──────────────────────────────────────────────────────────────

  function keyerPending(): boolean {
    return !menuOpen && (keyer.sequence.length > 0 || keyer.spaceArmed);
  }

  function schedule(): void {
    if (frameCancel || !started) return;
    if (press === null && !keyerPending()) return;
    frameCancel = scheduler.requestFrame(onFrame);
  }

  function onFrame(): void {
    frameCancel = null;
    now = clock.now();
    if (press === null && keyerPending()) {
      runKeyer({ type: "tick", timestamp: now }, activeSource ?? "keyboard");
    }
    emit();
    schedule();
  }

  // ── interrupt (the Alarm took the switch) ───────────────────────────────

  /**
   * Drops the press in flight without classifying it, silences the sidetone, resets the Keyer
   * (so no pending sequence or armed space survives) and closes the menu without an
   * announcement. Nothing is keyed and nothing is chosen.
   */
  function onInterrupt(): void {
    press = null;
    sound.stopSidetone();
    resetKeyer();
    closeMenu();
    frameCancel?.();
    frameCancel = null;
    emit();
  }

  // ── lifecycle ───────────────────────────────────────────────────────────

  function applySettings(next: Settings): void {
    sound.setMode(next.soundMode);
    speaker.setVoiceURI(next.voiceURI);
    if (next.keyingMode !== appliedKeyingMode) {
      appliedKeyingMode = next.keyingMode;
      keyerOptions = keyerOptionsFor(next.keyingMode);
      resetKeyer();
      hub.setSwitchingMode(next.keyingMode);
    }
  }

  rebuild();

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    start() {
      if (started) return;
      started = true;
      applySettings(settings.getSettings());
      if (appliedKeyingMode === "two-switch") hub.setSwitchingMode("two-switch");
      unsubscribers = [
        hub.subscribe(onSwitch),
        settings.subscribe((next) => {
          applySettings(next);
          emit();
        }),
        speaker.subscribeVoices(emit),
      ];
      if (suggestions) unsubscribers.push(suggestions.subscribe(emit));
      if (hub.onInterrupt) unsubscribers.push(hub.onInterrupt(onInterrupt));
      hub.start();
      emit();
      // After the first render: start the lazy word-list load (Requirement 10.1).
      suggestions?.load();
    },
    stop() {
      if (!started) return;
      // The hub ends a press in flight with an "up" when it stops, so nothing stays stuck.
      hub.stop();
      for (const off of unsubscribers) off();
      unsubscribers = [];
      started = false;
      frameCancel?.();
      frameCancel = null;
      sound.stopSidetone();
      press = null;
    },
    onAlarm(listener) {
      alarmListeners.add(listener);
      return () => {
        alarmListeners.delete(listener);
      };
    },
    onNavigate(listener) {
      navigateListeners.add(listener);
      return () => {
        navigateListeners.delete(listener);
      };
    },
  };
}
