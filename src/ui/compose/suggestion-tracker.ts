/**
 * The suggestions the Compose screen shows for the current message, and when to announce them.
 *
 * The views are memoised by message and list, so the screen gets the same array until either
 * changes. A list is announced only when it differs from the last one announced, so a partner
 * using a screen reader hears each new list once, joined to the letter that caused it.
 */

import type { SuggestionKind } from "../../compose";
import type { Announcer } from "../shared/emitter";
import { suggestionAnnouncement } from "./suggestion-announce";
import type { SuggestionService } from "./suggestion-service";
import { suggestionViews } from "./suggestion-view";
import type { SuggestionView } from "./suggestion-view";

export interface AcceptedSuggestion {
  readonly kind: SuggestionKind;
  readonly text: string;
  readonly replaces?: "finished-word";
}

export interface SuggestionTracker {
  views(message: string): readonly SuggestionView[];
  /** The text to announce for this message's list, or null when it is empty or unchanged. */
  nextAnnouncement(message: string): string | null;
  /**
   * Whether a suggestion frozen in the menu still fits the message: kind, text (ignoring case)
   * and what it replaces must all match a current suggestion.
   */
  stillFits(accepted: AcceptedSuggestion, message: string): boolean;
}

export function createSuggestionTracker(service?: SuggestionService): SuggestionTracker {
  let memo: {
    message: string;
    list: readonly unknown[];
    views: readonly SuggestionView[];
  } | null = null;
  let announcedKey = "";

  function views(message: string): readonly SuggestionView[] {
    if (!service) return [];
    const list = service.compute(message);
    if (memo && memo.message === message && memo.list === list) return memo.views;
    memo = { message, list, views: suggestionViews(message, list) };
    return memo.views;
  }

  return {
    views,
    nextAnnouncement(message) {
      if (!service) return null;
      const result = suggestionAnnouncement(announcedKey, views(message));
      announcedKey = result.key;
      return result.text;
    },
    stillFits(accepted, message) {
      const text = accepted.text.toLowerCase();
      return (service?.compute(message) ?? []).some(
        (current) =>
          current.kind === accepted.kind &&
          current.text.toLowerCase() === text &&
          current.replaces === accepted.replaces,
      );
    },
  };
}

export interface SuggestionAnnouncementDeps {
  readonly tracker: SuggestionTracker;
  readonly announcer: Announcer;
  message(): string;
  /** While the menu is open its own announcements stand; suggestions wait until it closes. */
  menuOpen(): boolean;
}

/**
 * Runs a step that may change the message, then announces the new suggestions once. When the
 * step has already announced something (the letter), the suggestions join it in one
 * live-region update, so a screen reader does not cut the letter off.
 */
export function withSuggestionAnnouncement(deps: SuggestionAnnouncementDeps, step: () => void) {
  const messageBefore = deps.message();
  const idBefore = deps.announcer.current().id;
  step();
  if (deps.menuOpen() || deps.message() === messageBefore) return;
  const text = deps.tracker.nextAnnouncement(deps.message());
  if (text === null) return;
  const current = deps.announcer.current();
  if (current.id !== idBefore && current.text !== "") {
    deps.announcer.amend(`${current.text.replace(/\.$/, "")}. ${text}`);
  } else {
    deps.announcer.announce(text);
  }
}
