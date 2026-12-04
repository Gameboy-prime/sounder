/**
 * What the Compose menu items do. Each action changes the composer or asks for something, and
 * returns what the controller should do once the menu has closed, so no action leaves a flag
 * behind for the menu to read later.
 */

import type { ComposerInput } from "../../compose";
import type { Clock } from "../../input";
import { NO_OUTCOME } from "./menu-registry";
import type { ComposeControllerActions } from "./menu-registry";
import type { SuggestionService } from "./suggestion-service";
import type { SuggestionTracker } from "./suggestion-tracker";

export interface ComposeActionsDeps {
  /** Applies one input to the session's composer and handles what it reports. */
  applyToComposer(input: ComposerInput): void;
  message(): string;
  /** Clock time for the composer inputs. */
  readonly clock: Clock;
  readonly tracker: SuggestionTracker;
  /** Forgets learned words; absent when no suggestion service is wired. */
  readonly suggestions?: Pick<SuggestionService, "clearLearned">;
  /** Shows the "learned words cleared" notice until the next press. */
  showLearnedCleared(): void;
  raiseAlarm(): void;
}

export function createComposeActions(deps: ComposeActionsDeps): ComposeControllerActions {
  return {
    applyCommand(command) {
      deps.applyToComposer({ type: "menu-command", command, timestamp: deps.clock.now() });
      return NO_OUTCOME;
    },
    // The menu closes after every chosen item, so Close needs nothing more.
    closeMenu: () => NO_OUTCOME,
    acceptSuggestion(suggestion) {
      if (!deps.tracker.stillFits(suggestion, deps.message())) {
        return { type: "announce", text: "That suggestion no longer fits. Menu closed." };
      }
      deps.applyToComposer({
        type: "accept-suggestion",
        text: suggestion.text,
        ...(suggestion.replaces ? { replaces: suggestion.replaces } : {}),
        timestamp: deps.clock.now(),
      });
      return NO_OUTCOME;
    },
    clearLearnedWords() {
      deps.suggestions?.clearLearned();
      deps.showLearnedCleared();
      return { type: "announce", text: "Learned words cleared. Menu closed." };
    },
    navigate: (target) => ({ type: "navigate", target }),
    raiseAlarm() {
      deps.raiseAlarm();
      return NO_OUTCOME;
    },
  };
}
