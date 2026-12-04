/**
 * Scan screen controller: one fixed scan list driven by the switch, for the simple screens
 * (About, welcome choices). Tap moves to the next item and wraps, hold chooses it, long hold goes
 * back; the last item is always Back (one-switch.md rules 2 and 3). Presses are classified with
 * `scanGesture` and the session's effective timing for their source, as on every switch screen.
 *
 * Plain TypeScript; `useScanScreen` wraps it for React.
 */

import type { Session } from "../../compose";
import type { EffectiveTiming } from "../../engine";
import type { SwitchSource } from "../../input";
import type { SettingsStore } from "../../state";
import type { LiveAnnouncement } from "./announce";
import { joinSentences } from "./announce";
import { createAnnouncer, createEmitter } from "./emitter";
import type { ScanItemView } from "./ScanList";
import { scanGesture } from "./scan-gesture";
import { nextScanIndex } from "./scan-step";
import { createSwitchPresses } from "./switch-presses";
import type { FinishedPress, SwitchPressesDeps } from "./switch-presses";

export interface ScanScreenDeps extends SwitchPressesDeps {
  readonly session: Pick<Session, "effective">;
  readonly settings: Pick<SettingsStore, "getSettings">;
}

export interface ScanScreenSnapshot<T extends ScanItemView> {
  readonly items: readonly T[];
  readonly index: number;
  readonly announcement: LiveAnnouncement;
  readonly activeSource: SwitchSource | null;
  readonly timing: EffectiveTiming;
  readonly now: number;
  readonly pressStartedAt: number | null;
}

export interface ScanScreenController<T extends ScanItemView> {
  getSnapshot(): ScanScreenSnapshot<T>;
  subscribe(listener: () => void): () => void;
  start(): void;
  stop(): void;
  /** A hold on an item other than Back. */
  onChoose(listener: (item: T) => void): () => void;
  /** A hold on Back, or a long hold anywhere. */
  onBack(listener: () => void): () => void;
}

export interface ScanScreenOptions<T extends ScanItemView> {
  readonly title: string;
  /** In scan order; the last is Back. */
  readonly items: readonly T[];
  readonly initialIndex?: number;
}

/** What is announced when an item is highlighted: its label, then its line. */
function announceItem(item: ScanItemView): string {
  return item.description === undefined ? item.label : joinSentences(item.label, item.description);
}

export function createScanScreenController<T extends ScanItemView>(
  deps: ScanScreenDeps,
  options: ScanScreenOptions<T>,
): ScanScreenController<T> {
  const { items } = options;
  let index = Math.min(Math.max(0, options.initialIndex ?? 0), Math.max(0, items.length - 1));
  const first = items[index];
  const announcer = createAnnouncer(joinSentences(options.title, first ? announceItem(first) : ""));
  const changes = createEmitter();
  const chosen = createEmitter<T>();
  const backs = createEmitter();
  let snapshot: ScanScreenSnapshot<T>;

  function onPress(press: FinishedPress): void {
    const gesture = scanGesture(
      press.upAt - press.downAt,
      deps.session.effective(press.source),
      deps.settings.getSettings().keyingMode === "two-switch",
      press.switchId,
    );
    if (gesture === "next") {
      index = nextScanIndex(index, items.length);
      const item = items[index];
      if (item) announcer.announce(announceItem(item));
    } else if (gesture === "back") {
      backs.emit();
    } else if (gesture === "choose") {
      const item = items[index];
      deps.sound.playItemChosen();
      if (!item || item.kind === "back") backs.emit();
      else chosen.emit(item);
    }
  }

  const presses = createSwitchPresses(deps, { onPress, changed: emit });

  function rebuild(): void {
    const source = presses.activeSource();
    snapshot = {
      items,
      index,
      announcement: announcer.current(),
      activeSource: source,
      timing: deps.session.effective(source ?? "keyboard"),
      now: presses.now(),
      pressStartedAt: presses.pressStartedAt(),
    };
  }

  function emit(): void {
    rebuild();
    changes.emit();
  }

  rebuild();

  return {
    getSnapshot: () => snapshot,
    subscribe: changes.subscribe,
    start() {
      presses.start();
      emit();
    },
    stop: () => presses.stop(),
    onChoose: chosen.subscribe,
    onBack: backs.subscribe,
  };
}
