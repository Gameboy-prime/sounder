/**
 * The two small pieces every screen controller needs: listeners to notify, and announcements
 * whose id changes each time so a live region repeats a text said twice.
 */

import type { LiveAnnouncement } from "./announce";

export interface Emitter<T> {
  /** Returns the unsubscribe function. */
  subscribe(listener: (value: T) => void): () => void;
  /**
   * Calls every listener subscribed when the call began, so a listener that unsubscribes
   * itself or another listener mid-emit does not stop the rest from hearing this value.
   */
  emit(value: T): void;
}

export function createEmitter<T = void>(): Emitter<T> {
  const listeners = new Set<(value: T) => void>();
  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    emit(value) {
      for (const listener of [...listeners]) listener(value);
    },
  };
}

export interface Announcer {
  /** Makes `text` the current announcement, with an id one greater than the last. */
  announce(text: string): LiveAnnouncement;
  /** Replaces the current text without a new id, so it is read as one update. */
  amend(text: string): LiveAnnouncement;
  current(): LiveAnnouncement;
}

/** Starts at id 0 with no text, or at id 1 with `initialText` (a screen's opening words). */
export function createAnnouncer(initialText?: string): Announcer {
  let current: LiveAnnouncement =
    initialText === undefined ? { id: 0, text: "" } : { id: 1, text: initialText };
  return {
    announce(text) {
      current = { id: current.id + 1, text };
      return current;
    },
    amend(text) {
      current = { id: current.id, text };
      return current;
    },
    current: () => current,
  };
}
