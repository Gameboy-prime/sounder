/**
 * PWA_Status controller: turns service-worker callbacks and switch events into PWA notes
 * reducer events, performs the reducer's effects and publishes a snapshot for the UI
 * (`useSyncExternalStore`).
 *
 * The service worker sits behind the small `PwaAdapter` interface (src/app/pwa-register.ts
 * in the browser, a fake in tests). The hub subscription is passive: it only reads `down` and
 * `up`, never prevents a default, never moves focus and never touches the Compose controller,
 * so switch processing is the same with or without the Ready_Note.
 */

import type { SwitchEvent } from "../input";
import type { OfflineNoteStore } from "../state";
import type { ScreenHub } from "../ui/shared/screen-hub";
import { initialPwaNotesState, pwaNotesReduce } from "./pwa-notes";
import type { PwaAnnouncement, PwaNotesEvent, PwaNotesState } from "./pwa-notes";

export interface PwaListeners {
  onOfflineReady(): void;
  onNeedRefresh(): void;
  onRegisterError(error: unknown): void;
}

/** The side-effect boundary for the service worker. Faked in tests. */
export interface PwaAdapter {
  start(listeners: PwaListeners): void;
  /** Activates the waiting worker; the page reloads when it takes control. */
  applyUpdate(): Promise<void>;
}

export interface PwaStatusDeps {
  /** null: no PWA (tests, or a build without the plugin). */
  readonly adapter: PwaAdapter | null;
  /** alarm.screenHub: forwards presses only while the Alarm is idle. */
  readonly hub: Pick<ScreenHub, "subscribe">;
  readonly seen: OfflineNoteStore;
  readonly isAlarmActive: () => boolean;
  /** Called just before an update is applied, to keep the Message and log (D6). */
  readonly saveCarryOver: () => void;
}

export interface PwaSnapshot {
  readonly readyNote: "hidden" | "shown";
  readonly updateWaiting: boolean;
  /** onOfflineReady fired during this page load (a test hook). */
  readonly offlineReady: boolean;
  readonly registration: "none" | "registered" | "failed";
  readonly announcement: PwaAnnouncement | null;
}

export interface PwaStatus {
  getSnapshot(): PwaSnapshot;
  subscribe(listener: () => void): () => void;
  /** Starts the adapter (once) and subscribes to the hub. */
  start(): void;
  /** Unsubscribes from the hub. */
  stop(): void;
  /** The Update_Item's confirmed action. Ignored unless an update waits and the Alarm is idle. */
  requestUpdate(): void;
}

export function createPwaStatus(deps: PwaStatusDeps): PwaStatus {
  let notes: PwaNotesState = initialPwaNotesState();
  let offlineReady = false;
  let registration: PwaSnapshot["registration"] = "none";
  let snapshot: PwaSnapshot = build();
  let adapterStarted = false;
  let unsubscribeHub: (() => void) | null = null;
  const listeners = new Set<() => void>();

  function build(): PwaSnapshot {
    return {
      readyNote: notes.readyNote,
      updateWaiting: notes.updateWaiting,
      offlineReady,
      registration,
      announcement: notes.announcement,
    };
  }

  function publish(): void {
    const next = build();
    const same =
      next.readyNote === snapshot.readyNote &&
      next.updateWaiting === snapshot.updateWaiting &&
      next.offlineReady === snapshot.offlineReady &&
      next.registration === snapshot.registration &&
      next.announcement === snapshot.announcement;
    if (same) return;
    snapshot = next;
    for (const listener of [...listeners]) listener();
  }

  function dispatch(event: PwaNotesEvent): void {
    const result = pwaNotesReduce(notes, event);
    notes = result.state;
    for (const effect of result.effects) {
      if (effect === "store-seen") deps.seen.markSeen();
      else if (effect === "apply-update") {
        deps.saveCarryOver();
        void deps.adapter?.applyUpdate().catch(() => {
          // The page keeps running the current version; `applying` stays set (Error Handling).
        });
      }
    }
    publish();
  }

  const onSwitch = (event: SwitchEvent): void => {
    dispatch({ type: event.type === "down" ? "switch-down" : "switch-up" });
  };

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    start() {
      unsubscribeHub ??= deps.hub.subscribe(onSwitch);
      if (adapterStarted || !deps.adapter) return;
      adapterStarted = true;
      registration = "registered";
      deps.adapter.start({
        onOfflineReady() {
          offlineReady = true;
          dispatch({ type: "offline-ready", seenStored: deps.seen.hasSeen() });
        },
        onNeedRefresh() {
          dispatch({ type: "need-refresh" });
        },
        onRegisterError() {
          registration = "failed";
          publish();
        },
      });
      publish();
    },
    stop() {
      unsubscribeHub?.();
      unsubscribeHub = null;
    },
    requestUpdate() {
      dispatch({ type: "apply-requested", alarmActive: deps.isAlarmActive() });
    },
  };
}
