/**
 * PWA notes reducer: decides when the "Ready offline" note shows and hides, when the
 * "Update ready" menu item exists, and when an update may be applied.
 *
 * Pure and total: no clock, no timer, no DOM, no imports. Every event in every state returns a
 * valid state. Side effects are returned as effects for the PWA_Status controller to perform.
 *
 * - The note shows on the first `offline-ready` of this page load when the seen flag is not
 *   stored, and hides on the release of the first press that began after it appeared, so the
 *   press that was already down when it appeared cannot hide it unread.
 *   No timer hides it (one-switch.md: nothing important disappears on a timer).
 * - An update is applied only on the operator's request, once, and never while the Alarm is
 *   active, so a call for help is never cut off by a reload.
 */

export interface PwaAnnouncement {
  readonly id: number;
  readonly text: string;
}

export interface PwaNotesState {
  readonly readyNote: "hidden" | "shown";
  /** True once a press has begun since the note appeared. */
  readonly pressSinceShown: boolean;
  /** The note has been shown during this page load, so it never shows twice in one visit. */
  readonly shownThisLoad: boolean;
  readonly updateWaiting: boolean;
  readonly applying: boolean;
  readonly announcement: PwaAnnouncement | null;
}

export type PwaNotesEvent =
  | { readonly type: "offline-ready"; readonly seenStored: boolean }
  | { readonly type: "need-refresh" }
  | { readonly type: "switch-down" }
  | { readonly type: "switch-up" }
  | { readonly type: "apply-requested"; readonly alarmActive: boolean };

export type PwaEffect = "store-seen" | "apply-update";

export interface PwaNotesResult {
  readonly state: PwaNotesState;
  readonly effects: readonly PwaEffect[];
}

export const READY_OFFLINE_TEXT = "Ready offline";
export const UPDATE_READY_TEXT = "Update ready in the menu";

const NO_EFFECTS: readonly PwaEffect[] = Object.freeze([]);

export function initialPwaNotesState(): PwaNotesState {
  return {
    readyNote: "hidden",
    pressSinceShown: false,
    shownThisLoad: false,
    updateWaiting: false,
    applying: false,
    announcement: null,
  };
}

function announce(state: PwaNotesState, text: string): PwaAnnouncement {
  return { id: (state.announcement?.id ?? 0) + 1, text };
}

export function pwaNotesReduce(state: PwaNotesState, event: PwaNotesEvent): PwaNotesResult {
  const unchanged: PwaNotesResult = { state, effects: NO_EFFECTS };
  switch (event.type) {
    case "offline-ready":
      if (event.seenStored || state.shownThisLoad) return unchanged;
      return {
        state: {
          ...state,
          readyNote: "shown",
          pressSinceShown: false,
          shownThisLoad: true,
          announcement: announce(state, READY_OFFLINE_TEXT),
        },
        effects: ["store-seen"],
      };
    case "need-refresh":
      if (state.updateWaiting) return unchanged;
      return {
        state: { ...state, updateWaiting: true, announcement: announce(state, UPDATE_READY_TEXT) },
        effects: NO_EFFECTS,
      };
    case "switch-down":
      if (state.readyNote !== "shown" || state.pressSinceShown) return unchanged;
      return { state: { ...state, pressSinceShown: true }, effects: NO_EFFECTS };
    case "switch-up":
      if (state.readyNote !== "shown" || !state.pressSinceShown) return unchanged;
      return {
        state: { ...state, readyNote: "hidden", pressSinceShown: false },
        effects: NO_EFFECTS,
      };
    case "apply-requested":
      if (!state.updateWaiting || event.alarmActive || state.applying) return unchanged;
      return { state: { ...state, applying: true }, effects: ["apply-update"] };
    default:
      return unchanged;
  }
}
