/**
 * Suggestion announcements for the polite live region: only when the list changes, never for
 * an empty list, so a screen reader user hears each new list once.
 */

import type { SuggestionView } from "./suggestion-view";

/** The spoken labels joined by newlines; equal lists give equal keys. */
export function suggestionKey(list: readonly SuggestionView[]): string {
  return list.map((s) => s.spokenLabel).join("\n");
}

export function suggestionAnnouncement(
  previousKey: string,
  list: readonly SuggestionView[],
): { readonly key: string; readonly text: string | null } {
  const key = suggestionKey(list);
  if (list.length === 0 || key === previousKey) return { key, text: null };
  return { key, text: `Suggestions: ${list.map((s) => s.spokenLabel).join(", ")}` };
}
