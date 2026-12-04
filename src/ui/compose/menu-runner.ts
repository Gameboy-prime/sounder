/**
 * Runs the Compose action menu: keeps the menu navigator's state and carries out the effects
 * it returns, in order, against the sound service, the announcer and the menu actions.
 *
 * The menu's rules stay in menu-nav.ts; this module only connects them, so the controller
 * needs to know nothing about confirmations, submenus or what a chosen item says.
 */

import type { SoundService } from "../../speech";
import type { Announcer } from "../shared/emitter";
import { buildMenuItems, NO_OUTCOME, suggestionMenuItems } from "./menu-registry";
import type {
  ActionOutcome,
  ComposeControllerActions,
  MenuItem,
  NavigationTarget,
} from "./menu-registry";
import { CLOSED_MENU, menuReduce, menuView } from "./menu-nav";
import type { MenuEffect, MenuGesture, MenuView } from "./menu-nav";
import type { SuggestionView } from "./suggestion-view";

export interface MenuRunnerDeps {
  readonly menuRegistry: readonly MenuItem[];
  /** Items that come and go (the Update item), read once each time the menu opens. */
  readonly dynamicMenuItems?: () => readonly MenuItem[];
  /** True when suggestions are wired, so the list is rebuilt with them on every open. */
  readonly withSuggestions: boolean;
  readonly actions: ComposeControllerActions;
  readonly sound: Pick<SoundService, "playMenuOpened" | "playItemChosen">;
  readonly announcer: Announcer;
  /** The menu has just closed, so the keyer starts clean. */
  onClosed(): void;
  /** A chosen item asked for another screen. Called once the menu is closed. */
  onNavigate(target: NavigationTarget): void;
}

export interface MenuRunner {
  isOpen(): boolean;
  view(): MenuView;
  /** Opens the menu with these suggestions first, frozen until it closes. */
  open(suggestions: readonly SuggestionView[]): void;
  move(gesture: Exclude<MenuGesture["type"], "open">): void;
}

export function createMenuRunner(deps: MenuRunnerDeps): MenuRunner {
  const baseItems = buildMenuItems(deps.menuRegistry);
  let state = CLOSED_MENU;

  function carryOut(effect: MenuEffect, outcome: ActionOutcome): ActionOutcome {
    switch (effect.type) {
      case "announce":
        deps.announcer.announce(effect.text);
        return outcome;
      case "sound":
        if (effect.cue === "menu-opened") deps.sound.playMenuOpened();
        else deps.sound.playItemChosen();
        return outcome;
      case "run-action":
        return effect.item.action(deps.actions) ?? outcome;
      case "closed":
        deps.onClosed();
        return outcome;
      case "choice-announcement":
        if (outcome.type === "announce") deps.announcer.announce(outcome.text);
        else if (effect.text !== null) deps.announcer.announce(effect.text);
        return outcome;
    }
  }

  function apply(gesture: MenuGesture): void {
    const result = menuReduce(state, gesture);
    state = result.state;
    let outcome = NO_OUTCOME;
    for (const effect of result.effects) outcome = carryOut(effect, outcome);
    if (outcome.type === "navigate") deps.onNavigate(outcome.target);
  }

  return {
    isOpen: () => state.open,
    view: () => menuView(state),
    open(suggestions) {
      const dynamic = deps.dynamicMenuItems?.() ?? [];
      // Suggestions (orders 1 to 3) come before Space, so the first item is the top suggestion.
      const items =
        deps.withSuggestions || dynamic.length > 0
          ? buildMenuItems([...deps.menuRegistry, ...dynamic, ...suggestionMenuItems(suggestions)])
          : baseItems;
      apply({ type: "open", items });
    },
    move: (type) => apply({ type }),
  };
}
