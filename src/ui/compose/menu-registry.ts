/**
 * The action menu registry.
 *
 * The menu component renders whatever `buildMenuItems` returns and never special-cases
 * an item by id, so features add their items (Phrases, More, Alarm, suggestions) by
 * appending to the registry.
 */

import type { CommandCode } from "../../engine";
import type { SuggestionView } from "./suggestion-view";
import type { AcceptedSuggestion } from "./suggestion-tracker";
import { COMMAND_NAME } from "./command-names";
import { UI_WORDS } from "../shared/ui-words";

/**
 * What the controller does after a chosen item's action has run, beyond closing the menu.
 * Returned as a value so the menu rules never wait on state an action left behind.
 */
export type ActionOutcome =
  | { readonly type: "none" }
  /** Said in place of the usual "<item>. Menu closed." */
  | { readonly type: "announce"; readonly text: string }
  /** Show another screen once the menu has closed. */
  | { readonly type: "navigate"; readonly target: NavigationTarget };

export const NO_OUTCOME: ActionOutcome = { type: "none" };

/** What a menu item may ask the controller to do. */
export interface ComposeControllerActions {
  /** Applies a command to the composer, as if the operator had keyed it. */
  applyCommand(command: CommandCode | "clear-confirmed"): ActionOutcome;
  closeMenu(): ActionOutcome;
  /** Accepts a suggestion if it still fits the message; otherwise leaves the message alone. */
  acceptSuggestion(suggestion: AcceptedSuggestion): ActionOutcome;
  /** Forgets every learned word and word pair. Keeps the operator's shorthand. */
  clearLearnedWords(): ActionOutcome;
  /** Asks the App to show another screen, after the menu has closed. */
  navigate(target: NavigationTarget): ActionOutcome;
  /** Raises the alarm through the same channel as keyed SOS. */
  raiseAlarm(): ActionOutcome;
}

/** The screens a menu item may ask the App to show. */
export type NavigationTarget = "phrases" | "tour" | "settings" | "learn" | "about";

export interface MenuItem {
  readonly id: string;
  readonly label: string;
  /** Accessible name when it differs from the visible label (for example "wtr, shorthand for Water"). */
  readonly spokenLabel?: string;
  /** The Morse command code that does the same thing, shown as a hint. */
  readonly commandHint?: CommandCode;
  readonly order: number;
  /** When set, choosing the item first shows a two-item confirmation. */
  readonly confirm?: { readonly confirmLabel: string; readonly cancelLabel: string };
  /** When set, choosing the item shows these items, then Back, in place of the top list. */
  readonly submenu?: readonly MenuItem[];
  /**
   * Runs the item against the controller. An item that only causes a side effect (the
   * Update item) returns nothing, which means no outcome.
   */
  action(controller: ComposeControllerActions): ActionOutcome | void;
}

/** Stable sort by `order`: equal orders keep their registry order. */
export function buildMenuItems(registry: readonly MenuItem[]): readonly MenuItem[] {
  return registry
    .map((item, index) => ({ item, index }))
    .sort((a, b) => a.item.order - b.item.order || a.index - b.index)
    .map(({ item }) => item);
}

export const coreMenuItems: readonly MenuItem[] = [
  {
    id: "space",
    label: COMMAND_NAME["cmd:space"],
    commandHint: "cmd:space",
    order: 10,
    action: (c) => c.applyCommand("cmd:space"),
  },
  {
    id: "delete",
    label: COMMAND_NAME["cmd:delete-char"],
    commandHint: "cmd:delete-char",
    order: 20,
    action: (c) => c.applyCommand("cmd:delete-char"),
  },
  {
    id: "speak",
    label: COMMAND_NAME["cmd:speak"],
    commandHint: "cmd:speak",
    order: 30,
    action: (c) => c.applyCommand("cmd:speak"),
  },
  {
    id: "clear",
    label: "Clear message",
    order: 40,
    confirm: { confirmLabel: "Clear message", cancelLabel: UI_WORDS.cancel },
    action: (c) => c.applyCommand("clear-confirmed"),
  },
  { id: "close", label: UI_WORDS.close, order: 1000, action: (c) => c.closeMenu() },
];

/** Items for the vocabulary feature. The App appends them to the registry. */
export const vocabularyMenuItems: readonly MenuItem[] = [
  {
    id: "clear-learned",
    label: "Clear learned words",
    // After "Clear message" (40), before "Close" (1000).
    order: 45,
    confirm: { confirmLabel: "Clear learned words", cancelLabel: UI_WORDS.cancel },
    action: (c) => c.clearLearnedWords(),
  },
];

/** The Phrases item: right after Speak (30), before Clear message (40). The App appends it. */
export const phrasesMenuItems: readonly MenuItem[] = [
  { id: "phrases", label: "Phrases", order: 35, action: (c) => c.navigate("phrases") },
];

/** The Alarm item: after the other commands, before Close (1000). The App appends it. */
export const alarmMenuItems: readonly MenuItem[] = [
  {
    id: "alarm",
    label: COMMAND_NAME["cmd:alarm"],
    commandHint: "cmd:alarm",
    order: 900,
    action: (c) => c.raiseAlarm(),
  },
];

/**
 * The More item: after Clear learned words, before Alarm (900). Choosing it shows How it
 * works, Settings, Learn and About, then Back. The App appends it.
 */
export const moreMenuItems: readonly MenuItem[] = [
  {
    id: "more",
    label: "More",
    order: 850,
    submenu: [
      { id: "how-it-works", label: "How it works", order: 1, action: (c) => c.navigate("tour") },
      { id: "settings", label: "Settings", order: 2, action: (c) => c.navigate("settings") },
      { id: "learn", label: "Learn", order: 3, action: (c) => c.navigate("learn") },
      { id: "about", label: "About", order: 4, action: (c) => c.navigate("about") },
    ],
    action: () => undefined,
  },
];

/**
 * The Update item: after Alarm (900), before Close (1000). The App supplies it, through the
 * controller's `dynamicMenuItems`, only while a new version waits. Choosing it shows the
 * usual confirmation with Cancel first; "Update now" calls `applyUpdate`, which the App wires
 * to the PWA status. This module knows nothing about service workers.
 */
export function updateMenuItems(applyUpdate: () => void): readonly MenuItem[] {
  return [
    {
      id: "update",
      label: "Update ready",
      order: 950,
      confirm: { confirmLabel: "Update now", cancelLabel: UI_WORDS.cancel },
      action: () => applyUpdate(),
    },
  ];
}

/** One item per suggestion, in rank order, before Space (order 10). */
export function suggestionMenuItems(suggestions: readonly SuggestionView[]): readonly MenuItem[] {
  return suggestions.map((s, i) => ({
    id: s.id,
    label: s.label,
    spokenLabel: s.spokenLabel,
    order: 1 + i,
    action: (c: ComposeControllerActions) =>
      c.acceptSuggestion(
        s.replaces
          ? { kind: s.kind, text: s.text, replaces: s.replaces }
          : { kind: s.kind, text: s.text },
      ),
  }));
}
