import { useLayoutEffect, useRef, useState } from "react";
import { useElementWidth } from "../shared/useElementWidth";
import { visiblePillCount } from "./suggestion-fit";
import type { SuggestionView } from "./suggestion-view";

interface SuggestionStripProps {
  /** Up to three suggestions in rank order. Strings are shown as plain completions. */
  readonly suggestions?: readonly (string | SuggestionView)[];
}

const MAX_PILLS = 3;

interface Pill {
  readonly key: string;
  readonly label: string;
  readonly trigger?: string;
  readonly display: string;
}

function toPill(item: string | SuggestionView): Pill {
  if (typeof item === "string") return { key: item, label: item, display: item };
  if (item.kind === "expansion" && item.trigger) {
    return { key: item.id, label: item.label, trigger: item.trigger, display: item.display };
  }
  return { key: item.id, label: item.label, display: item.label };
}

/**
 * The suggestion row: up to three pills in large type, in rank order. A shorthand expansion
 * shows both forms ("wtr → Water") and says "shorthand" to assistive technology, so the
 * marking does not rely on colour. Pills that do not fit in the one row are hidden, in rank
 * order from the end; the action menu still lists them all. The row keeps a fixed height, so
 * nothing below it moves.
 *
 * Switch path: none. The row is information only. Suggestions are chosen from the action
 * menu (long hold, then hold for the top one), so the row has no scan target, no focusable
 * element and no handler.
 */
export function SuggestionStrip({ suggestions = [] }: SuggestionStripProps) {
  const pills = suggestions.slice(0, MAX_PILLS).map(toPill);
  const rowRef = useRef<HTMLElement>(null);
  const rowWidth = useElementWidth(rowRef, 0);
  const listKey = pills.map((p) => p.label).join("\n");
  const [fit, setFit] = useState<{ key: string; width: number; count: number } | null>(null);
  const measured = fit !== null && fit.key === listKey && fit.width === rowWidth;
  const count = measured ? fit.count : pills.length;

  useLayoutEffect(() => {
    if (measured) return;
    const row = rowRef.current;
    if (!row) return;
    // Every pill is visible on this pass, so each one can be measured.
    const widths = [...row.querySelectorAll<HTMLElement>("[data-testid='suggestion-pill']")].map(
      (pill) => pill.getBoundingClientRect().width,
    );
    const width = row.getBoundingClientRect().width;
    const gap = Number.parseFloat(getComputedStyle(row).columnGap) || 0;
    const next = width > 0 ? visiblePillCount(width, widths, gap) : widths.length;
    setFit({ key: listKey, width: rowWidth, count: next });
  }, [measured, listKey, rowWidth]);

  return (
    <section
      aria-label="Suggestions"
      className="suggestions"
      data-testid="suggestions"
      ref={rowRef}
    >
      {pills.map((pill, i) => (
        <span
          key={pill.key}
          className="suggestions__pill"
          data-testid="suggestion-pill"
          hidden={i >= count}
        >
          {pill.trigger ? (
            <>
              <span className="suggestions__trigger">{pill.trigger}</span>
              <span className="suggestions__arrow" aria-hidden="true">
                {"\u2192"}
              </span>
              <span>{pill.display}</span>
              <span className="sr-only">, shorthand</span>
            </>
          ) : (
            pill.display
          )}
        </span>
      ))}
    </section>
  );
}
