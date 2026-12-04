/**
 * The Compose action menu as a pure navigator: the menu's state, a gesture, and the next state
 * with the effects the controller carries out. The rules of the menu live here so they can be
 * tested without a clock, a hub or a sound service.
 *
 * Switch path (one-switch.md): tap moves to the next item and wraps, hold chooses, long hold
 * goes back. Back leaves a confirmation or a submenu for the top list, and closes the top list.
 * Every submenu ends with Back, and every confirmation starts with Cancel.
 */

import { scanReduce } from "../../engine";
import type { CommandCode, ScanState } from "../../engine";
import { buildMenuItems } from "./menu-registry";
import type { MenuItem } from "./menu-registry";
import { UI_WORDS } from "../shared/ui-words";

interface MenuItemView {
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

export interface MenuState {
  readonly open: boolean;
  /** The top list, frozen when the menu opened so items cannot change under the operator. */
  readonly items: readonly MenuItem[];
  readonly scan: ScanState;
  /** The item waiting for its confirmation, or null. */
  readonly confirming: MenuItem | null;
  /** The item whose submenu is shown, or null on the top list. */
  readonly submenu: MenuItem | null;
  /** The top-list index to return to from a confirmation or a submenu. */
  readonly savedIndex: number;
}

export type MenuGesture =
  | { readonly type: "open"; readonly items: readonly MenuItem[] }
  | { readonly type: "next" }
  | { readonly type: "choose" }
  | { readonly type: "back" }
  /** Closes without a word, for when the Alarm takes the switch or an action closes the menu. */
  | { readonly type: "close" };

export type MenuEffect =
  | { readonly type: "announce"; readonly text: string }
  | { readonly type: "sound"; readonly cue: "menu-opened" | "item-chosen" }
  /** Run the chosen item's action. */
  | { readonly type: "run-action"; readonly item: MenuItem }
  /** The menu has just closed, so the keyer starts clean. */
  | { readonly type: "closed" }
  /**
   * What to say once a chosen item has run, unless its action gave its own text. Null keeps
   * the announcement the action made (Speak says "Spoken: …" itself).
   */
  | { readonly type: "choice-announcement"; readonly text: string | null };

export interface MenuResult {
  readonly state: MenuState;
  readonly effects: readonly MenuEffect[];
}

export const CLOSED_MENU: MenuState = {
  open: false,
  items: [],
  scan: { listLength: 0, index: 0 },
  confirming: null,
  submenu: null,
  savedIndex: 0,
};

const SUBMENU_BACK: MenuItemView = { id: "submenu-back", label: UI_WORDS.back };

function spokenLabelOf(item: MenuItem | MenuItemView | undefined): string {
  return item ? (item.spokenLabel ?? item.label) : "";
}

function itemView(item: MenuItem): MenuItemView {
  return {
    id: item.id,
    label: item.label,
    ...(item.spokenLabel !== undefined ? { spokenLabel: item.spokenLabel } : {}),
    ...(item.commandHint !== undefined ? { commandHint: item.commandHint } : {}),
  };
}

function submenuChildren(parent: MenuItem): readonly MenuItem[] {
  return buildMenuItems(parent.submenu ?? []);
}

/** The submenu's items, then Back. */
function submenuViews(parent: MenuItem): readonly MenuItemView[] {
  return [...submenuChildren(parent).map(itemView), SUBMENU_BACK];
}

export function menuView(state: MenuState): MenuView {
  const base = { index: state.scan.index, confirming: false, submenu: false };
  if (!state.open) return { ...base, open: false, title: "Menu", items: [], index: 0 };
  if (state.confirming) {
    const labels = state.confirming.confirm;
    return {
      ...base,
      open: true,
      title: `${state.confirming.label}?`,
      items: [
        { id: "cancel", label: labels?.cancelLabel ?? UI_WORDS.cancel },
        { id: "confirm", label: labels?.confirmLabel ?? "Confirm" },
      ],
      confirming: true,
    };
  }
  if (state.submenu) {
    return {
      ...base,
      open: true,
      title: state.submenu.label,
      items: submenuViews(state.submenu),
      submenu: true,
    };
  }
  return { ...base, open: true, title: "Menu", items: state.items.map(itemView) };
}

/** Back on the top list, with the item that led away highlighted again. */
function returnToTop(state: MenuState): MenuResult {
  return {
    state: {
      ...state,
      confirming: null,
      submenu: null,
      scan: { listLength: state.items.length, index: state.savedIndex },
    },
    effects: [{ type: "announce", text: `Menu. ${spokenLabelOf(state.items[state.savedIndex])}` }],
  };
}

/** A chosen item closes the menu; its action runs first, then the cue and the closing words. */
function chosen(item: MenuItem): MenuResult {
  return {
    state: CLOSED_MENU,
    effects: [
      { type: "run-action", item },
      { type: "sound", cue: "item-chosen" },
      { type: "closed" },
      {
        type: "choice-announcement",
        // Speak announces what was spoken, or that there was nothing to say.
        text: item.id === "speak" ? null : `${spokenLabelOf(item)}. Menu closed.`,
      },
    ],
  };
}

function choose(state: MenuState): MenuResult {
  const index = scanReduce(state.scan, { type: "choose" }).chosen;
  if (index === undefined) return { state, effects: [] };
  if (state.confirming) {
    return index === 0 ? returnToTop(state) : chosen(state.confirming);
  }
  if (state.submenu) {
    const child = submenuChildren(state.submenu)[index];
    return child ? chosen(child) : returnToTop(state);
  }
  const item = state.items[index];
  if (!item) return { state, effects: [] };
  if (item.submenu) {
    const list = submenuViews(item);
    return {
      state: {
        ...state,
        submenu: item,
        savedIndex: index,
        scan: { listLength: list.length, index: 0 },
      },
      effects: [
        { type: "sound", cue: "item-chosen" },
        { type: "announce", text: `${item.label}. ${list[0]?.label ?? ""}` },
      ],
    };
  }
  if (item.confirm) {
    return {
      state: { ...state, confirming: item, savedIndex: index, scan: { listLength: 2, index: 0 } },
      effects: [
        { type: "announce", text: `${item.label}? Cancel, or ${item.confirm.confirmLabel}.` },
      ],
    };
  }
  return chosen(item);
}

function open(items: readonly MenuItem[]): MenuResult {
  return {
    state: { ...CLOSED_MENU, open: true, items, scan: { listLength: items.length, index: 0 } },
    effects: [
      { type: "sound", cue: "menu-opened" },
      { type: "announce", text: `Menu open. ${spokenLabelOf(items[0])}` },
    ],
  };
}

export function menuReduce(state: MenuState, gesture: MenuGesture): MenuResult {
  if (gesture.type === "open") return open(gesture.items);
  if (!state.open) return { state, effects: [] };
  switch (gesture.type) {
    case "close":
      return { state: CLOSED_MENU, effects: [{ type: "closed" }] };
    case "next": {
      const next = { ...state, scan: scanReduce(state.scan, { type: "next" }).state };
      const item = menuView(next).items[next.scan.index];
      return { state: next, effects: [{ type: "announce", text: spokenLabelOf(item) }] };
    }
    case "choose":
      return choose(state);
    case "back":
      if (state.confirming || state.submenu) return returnToTop(state);
      return {
        state: CLOSED_MENU,
        effects: [{ type: "closed" }, { type: "announce", text: "Menu closed" }],
      };
  }
}
