/**
 * The stray-key notice: when a keyboard user presses a printable key, Enter or Backspace that
 * Sounder does not listen to, one polite line tells them which key it does listen to. It shows
 * in each screen's status line, stays until the next real press (a down of any switch), and
 * clears there.
 *
 * It only reads keydown events on the window. It never prevents one, never pushes an event
 * into the hub, and does no work on a press, so it cannot count as a press, delay one or key
 * anything. No timer: the notice leaves on a press, never by itself.
 *
 * Plain TypeScript on injected targets; `usePressControl.ts` wraps it for React.
 */

import { isStrayKey } from "../../input";
import type { EventTarget_, SwitchHub } from "../../input";
import type { LiveAnnouncement } from "./announce";
import { createEmitter } from "./emitter";

export interface StrayKeyNoticeDeps {
  /** The window, where keys arrive. */
  readonly target: EventTarget_;
  /** The real hub: its next `down` is the next real press, whichever source made it. */
  readonly hub: Pick<SwitchHub, "subscribe" | "getEnabledSources">;
  /** The keys Sounder listens to now, read on every key. */
  readonly listensTo: () => readonly string[];
  /** The sentence for the status line. */
  readonly message: (listensTo: readonly string[]) => string;
}

export interface StrayKeyNotice {
  /** The notice on show, or null. The same object until it changes. */
  getSnapshot(): LiveAnnouncement | null;
  subscribe(listener: () => void): () => void;
  start(): void;
  stop(): void;
  /**
   * Holds the notice back while something else reads keys on purpose (Settings, when it asks
   * for a key). Returns the function that lifts the hold.
   */
  suspend(): () => void;
}

export function createStrayKeyNotice(deps: StrayKeyNoticeDeps): StrayKeyNotice {
  const changes = createEmitter();
  let notice: LiveAnnouncement | null = null;
  let shownCount = 0;
  let suspensions = 0;
  let unsubscribeHub: (() => void) | null = null;

  function clear(): void {
    if (notice === null) return;
    notice = null;
    changes.emit();
  }

  const onKeyDown = (event: unknown): void => {
    // With the keyboard turned off in Settings no key is listened to, so nothing is "stray".
    if (suspensions > 0 || !deps.hub.getEnabledSources().has("keyboard")) return;
    const listensTo = deps.listensTo();
    if (!isStrayKey(event, listensTo)) return;
    // Said once: more stray keys leave the line as it is, and it is not read out again.
    if (notice !== null) return;
    shownCount += 1;
    notice = { id: shownCount, text: deps.message(listensTo) };
    changes.emit();
  };

  return {
    getSnapshot: () => notice,
    subscribe: changes.subscribe,
    start() {
      if (unsubscribeHub !== null) return;
      deps.target.addEventListener("keydown", onKeyDown);
      unsubscribeHub = deps.hub.subscribe((event) => {
        if (event.type === "down") clear();
      });
    },
    stop() {
      if (unsubscribeHub === null) return;
      deps.target.removeEventListener("keydown", onKeyDown);
      unsubscribeHub();
      unsubscribeHub = null;
      clear();
    },
    suspend() {
      suspensions += 1;
      clear();
      let lifted = false;
      return () => {
        if (lifted) return;
        lifted = true;
        suspensions -= 1;
      };
    },
  };
}
