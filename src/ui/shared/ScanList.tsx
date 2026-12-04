import { useLayoutEffect, useRef } from "react";
import type { ReactNode } from "react";
import "./scan-list.css";

export interface ScanItemView {
  readonly id: string;
  readonly label: string;
  readonly kind: "phrase" | "action" | "back" | "confirm" | "cancel" | "setting" | "card";
  /** Reason text when the item is an unavailable item. */
  readonly unavailable?: string;
  /** A current value, shown on the right in IBM Plex Mono (a setting row). */
  readonly value?: string;
  /** One line under the label saying what choosing it does (a card). */
  readonly description?: string;
}

interface ScanListProps<T extends ScanItemView> {
  /** Id of the visible list title that names the listbox. */
  readonly titleId: string;
  readonly items: readonly T[];
  /** The highlighted item. The controller keeps it valid; an out-of-range index highlights nothing. */
  readonly index: number;
  readonly reducedMotion: boolean;
  /** Extra content inside an item, beside its label (for example a theme Swatch). */
  readonly renderExtra?: (item: T) => ReactNode;
  /** Content under an item's label (for example an About section's text). */
  readonly renderBody?: (item: T) => ReactNode;
}

/**
 * An in-page scan list for the switch screens: one highlighted item at a time with the
 * scan highlight (a 4 px brass ring drawn inside the item's own box, a raised background and
 * the pointer mark "▶"), so the list never shifts when the highlight moves, large wrapped
 * text and visible "Unavailable: {reason}" lines. A setting row shows its value on the
 * right in IBM Plex Mono; a card shows a line under its label.
 *
 * Switch path: the list is driven by the screen's controller, never by pointer or scroll.
 * Tap moves the highlight to the next item and wraps, hold chooses it, long hold goes back.
 * The screen's lists end with an explicit Back or Cancel item.
 *
 * Scan order is list order, top to bottom, and it is the only focus order: the items are
 * not focusable, so the highlight is the single point of attention. The list itself is one
 * tab stop for keyboard helpers, with aria-activedescendant on the highlight. When the highlight
 * changes, the highlighted item is scrolled into view by the program.
 *
 * It renders what it is given and holds no Morse or timing logic.
 */
export function ScanList<T extends ScanItemView>({
  titleId,
  items,
  index,
  reducedMotion,
  renderExtra,
  renderBody,
}: ScanListProps<T>) {
  const listRef = useRef<HTMLUListElement>(null);
  const highlightedRef = useRef<HTMLLIElement>(null);

  useLayoutEffect(() => {
    const item = highlightedRef.current;
    const list = listRef.current;
    if (!item || typeof item.scrollIntoView !== "function") return;
    // A tall item shows from its start, so the beginning of a long phrase is always visible.
    const taller = list !== null && list.clientHeight > 0 && item.offsetHeight > list.clientHeight;
    item.scrollIntoView({ block: taller ? "start" : "nearest", behavior: "auto" });
  }, [index, items]);

  const highlightedItem = items[index];

  return (
    // The list is one tab stop (tabIndex 0) so that a keyboard helper can reach its scroll
    // region (axe scrollable-region-focusable). It never takes focus on its own, and the
    // keyboard source prevents the switch key's default, so Space cannot scroll it.
    // aria-activedescendant follows the highlight, as in the ARIA listbox pattern.
    <ul
      ref={listRef}
      role="listbox"
      tabIndex={0}
      aria-activedescendant={highlightedItem ? `scan-item-${highlightedItem.id}` : undefined}
      aria-labelledby={titleId}
      className={`scan-list${reducedMotion ? " scan-list--reduced-motion" : ""}`}
      data-testid="scan-list"
    >
      {items.map((item, i) => {
        const highlighted = i === index;
        const unavailable = item.unavailable !== undefined;
        const classes = [
          "scan-item",
          `scan-item--${item.kind}`,
          highlighted ? "is-highlighted" : "",
          unavailable ? "scan-item--unavailable" : "",
        ].filter(Boolean);
        return (
          <li
            key={item.id}
            ref={highlighted ? highlightedRef : undefined}
            id={`scan-item-${item.id}`}
            role="option"
            aria-selected={highlighted}
            aria-disabled={unavailable ? true : undefined}
            className={classes.join(" ")}
            data-testid="scan-item"
            data-highlighted={highlighted ? "true" : "false"}
            data-kind={item.kind}
          >
            <span className="scan-item__pointer" aria-hidden="true">
              {highlighted ? "\u25B6" : ""}
            </span>
            <span className="scan-item__body">
              <span className="scan-item__label" data-testid="scan-item-label">
                {item.label}
              </span>
              {item.description !== undefined ? (
                <span className="scan-item__description">{item.description}</span>
              ) : null}
              {renderBody ? renderBody(item) : null}
              {unavailable ? (
                <span className="scan-item__unavailable" data-testid="scan-item-unavailable">
                  Unavailable: {item.unavailable}
                </span>
              ) : null}
            </span>
            {renderExtra ? renderExtra(item) : null}
            {item.value !== undefined ? (
              <span className="scan-item__value" data-testid="scan-item-value">
                {item.value}
              </span>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
