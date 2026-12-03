/**
 * Quick phrases screen.
 *
 *   PhrasesScreen        — scan list of quick phrases; hold speaks, Edit phrases edits them by switch
 *   phrases-nav          — the pure navigator over the list, edit, actions and confirmation views
 *   phrases-controller   — wiring of switch, scan gestures, store, session, speaker and sound
 */

export { PhrasesScreen } from "./PhrasesScreen";
export { createPhrasesController } from "./phrases-controller";
export type {
  PhrasesController,
  PhrasesControllerDeps,
  PhrasesSnapshot,
} from "./phrases-controller";
export { usePhrasesController } from "./usePhrasesController";
export { INITIAL_VIEW, addReasonText, navItems, navReduce, navTitle } from "./phrases-nav";
export type { NavContext, NavEffect, NavResult, PhrasesView } from "./phrases-nav";
