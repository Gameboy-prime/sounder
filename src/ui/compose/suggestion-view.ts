/**
 * A suggestion as the Compose screen shows it, shared by the controller, the menu registry and
 * the strip. Plain data, no React.
 */

import { acceptText } from "../../compose";
import type { Suggestion, SuggestionKind } from "../../compose";

export interface SuggestionView {
  /** "suggestion-0" … "suggestion-2". */
  readonly id: string;
  readonly kind: SuggestionKind;
  /** As stored ("water"). */
  readonly text: string;
  /** For expansions: the token as typed ("wtr"). */
  readonly trigger?: string;
  /** Exactly what accepting would insert, capital included: "Water". */
  readonly display: string;
  /** Visible label: "Water", or "wtr → Water" for an expansion. */
  readonly label: string;
  /** Accessible name: "Water", or "wtr, shorthand for Water". */
  readonly spokenLabel: string;
}

/** Builds the views for a list, labelled with what one accept would add to `message`. */
export function suggestionViews(message: string, list: readonly Suggestion[]): readonly SuggestionView[] {
  return list.map((suggestion, i) => {
    const after = acceptText(message, suggestion.text);
    const head = message.slice(0, message.lastIndexOf(" ") + 1);
    const display = after.slice(head.length).trimEnd();
    const trigger = suggestion.kind === "expansion" ? (suggestion.trigger ?? "").toLowerCase() : undefined;
    const view: SuggestionView = {
      id: `suggestion-${i}`,
      kind: suggestion.kind,
      text: suggestion.text,
      display,
      label: trigger ? `${trigger} \u2192 ${display}` : display,
      spokenLabel: trigger ? `${trigger}, shorthand for ${display}` : display,
    };
    return trigger ? { ...view, trigger } : view;
  });
}
