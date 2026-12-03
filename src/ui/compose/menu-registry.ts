/**
 * The action menu registry.
 *
 * The menu component renders whatever `buildMenuItems` returns and never special-cases
 * an item by id, so later specs add Phrases, Settings, Learn, About and suggestions by
 * appending to the registry.
 */

import type { CommandCode } from "../../engine";

/** What a menu item may ask the controller to do. */
export interface ComposeControllerActions {
  /** Applies a command to the composer, as if the operator had keyed it. */
  applyCommand(command: CommandCode | "clear-confirmed"): void;
  closeMenu(): void;
}

export interface MenuItem {
  readonly id: string;
  readonly label: string;
  /** The Morse command code that does the same thing, shown as a hint. */
  readonly commandHint?: CommandCode;
  readonly order: number;
  /** When set, choosing the item first shows a two-item confirmation. */
  readonly confirm?: { readonly confirmLabel: string; readonly cancelLabel: string };
  action(controller: ComposeControllerActions): void;
}

/** Stable sort by `order`: equal orders keep their registry order. */
export function buildMenuItems(registry: readonly MenuItem[]): readonly MenuItem[] {
  return registry
    .map((item, index) => ({ item, index }))
    .sort((a, b) => a.item.order - b.item.order || a.index - b.index)
    .map(({ item }) => item);
}

export const coreMenuItems: readonly MenuItem[] = [
  { id: "space", label: "Space", commandHint: "cmd:space", order: 10, action: (c) => c.applyCommand("cmd:space") },
  { id: "delete", label: "Delete", commandHint: "cmd:delete-char", order: 20, action: (c) => c.applyCommand("cmd:delete-char") },
  { id: "speak", label: "Speak", commandHint: "cmd:speak", order: 30, action: (c) => c.applyCommand("cmd:speak") },
  {
    id: "clear",
    label: "Clear message",
    order: 40,
    confirm: { confirmLabel: "Clear message", cancelLabel: "Cancel" },
    action: (c) => c.applyCommand("clear-confirmed"),
  },
  { id: "close", label: "Close", order: 1000, action: (c) => c.closeMenu() },
];
