import { useLayoutEffect, useRef } from "react";
import { commandSequence } from "./tree-paths";
import { MorseMarks } from "../shared/MorseMarks";
import type { MenuView } from "./menu-nav";

interface ActionMenuProps {
  readonly menu: MenuView;
}

/**
 * The action menu: a scan list with one highlighted item (a 4 px brass ring inside the row, a
 * raised background and a pointer mark), readable from two metres. Its rows, level label and
 * highlight read the same tokens as every other scan list (scan-list.css, switch-screen.css).
 *
 * Switch path: opened by a long hold on Compose. Tap moves to the next item (wrapping),
 * hold chooses, long hold closes (or cancels a confirmation, or goes back from a submenu such
 * as More). The last item is always Close, Back in a submenu, or Cancel in a confirmation.
 * Nothing closes it on a timer.
 *
 * Scan order is list order. The component renders the list it is given and does not
 * special-case any item.
 *
 * A scrim (the ink colour at about 70 percent) dims the screen behind the menu. The menu
 * stops above the meter row and the key, and those sit above the scrim, so the operator
 * sees the press fill and the key move while scanning. The scrim has no handler and no role.
 */
export function ActionMenu({ menu }: ActionMenuProps) {
  const listRef = useRef<HTMLUListElement>(null);

  // Rows are as tall as a scan-list row, so a long menu can be taller than the room above the
  // key. The program scrolls the list to the highlight, so it is never out of sight.
  useLayoutEffect(() => {
    const item = listRef.current?.querySelector<HTMLElement>('[data-highlighted="true"]');
    if (typeof item?.scrollIntoView === "function") {
      item.scrollIntoView({ block: "nearest", behavior: "auto" });
    }
  }, [menu.index, menu.items, menu.open]);

  if (!menu.open) return null;
  // A long list uses a denser layout on short phones, chosen by count alone so no item is
  // special-cased.
  const dense = menu.items.length > 6;
  return (
    <>
      <div className="action-menu-scrim" aria-hidden="true" data-testid="action-menu-scrim" />
      <div
        className={`action-menu${dense ? " action-menu--dense" : ""}${menu.confirming ? " action-menu--confirming" : ""}`}
        data-testid="action-menu"
      >
        <h2 className="action-menu__title" id="action-menu-title">
          {menu.title}
        </h2>
        <ul
          role="listbox"
          aria-labelledby="action-menu-title"
          className="action-menu__list"
          ref={listRef}
          // One tab stop so a keyboard helper can reach the scroll region; the switch's key
          // is not the one that scrolls it.
          tabIndex={0}
        >
          {menu.items.map((item, i) => {
            const highlighted = i === menu.index;
            const hint = item.commandHint ? commandSequence(item.commandHint) : [];
            return (
              <li
                key={item.id}
                id={`menu-item-${item.id}`}
                role="option"
                aria-selected={highlighted}
                aria-label={item.spokenLabel}
                className={`action-menu__item${highlighted ? " is-highlighted" : ""}`}
                data-testid="menu-item"
                data-highlighted={highlighted ? "true" : "false"}
              >
                <span className="action-menu__pointer" aria-hidden="true">
                  {highlighted ? "\u25B6" : ""}
                </span>
                <span className="action-menu__label">{item.label}</span>
                {hint.length > 0 ? (
                  <span className="action-menu__hint">
                    <span className="sr-only">Code: </span>
                    <MorseMarks sequence={hint} />
                  </span>
                ) : null}
              </li>
            );
          })}
        </ul>
        <p className="action-menu__help">
          Tap: next. Hold: choose. Long hold:{" "}
          {menu.confirming ? "cancel" : menu.submenu ? "back" : "close"}.
        </p>
      </div>
    </>
  );
}
