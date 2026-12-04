/**
 * The Learn controller's dependencies, opening and interface, kept apart from the wiring so
 * the screen and the app can read them without the implementation.
 */

import type { Session } from "../../compose";
import type { LessonDefinition } from "../../data";
import type { Haptics } from "../../input";
import type { LearnProgressStore, LessonLengths, SettingsStore } from "../../state";
import type { Speaker } from "../../speech";
import type { SwitchPressesDeps } from "../shared/switch-presses";
import type { LearnSnapshot } from "./learn-snapshot";
import type { GuideOpener } from "./learn-views";

export interface LearnControllerDeps extends SwitchPressesDeps {
  readonly session: Session;
  readonly settings: Pick<SettingsStore, "getSettings">;
  readonly speaker: Speaker;
  readonly haptics: Pick<Haptics, "letterPulse">;
  readonly progress: LearnProgressStore;
  readonly lessons: readonly LessonDefinition[];
  readonly lessonLengths: LessonLengths;
}

/** The Learn screen opens on the lesson list (from More) or in the Guide (from the welcome choices). */
export type LearnOpening =
  { readonly kind: "list" } | { readonly kind: "guide"; readonly from: GuideOpener };

export interface LearnController {
  getSnapshot(): LearnSnapshot;
  subscribe(listener: () => void): () => void;
  start(): void;
  stop(): void;
  /** Keyed SOS. */
  onAlarm(listener: () => void): () => void;
  /** The operator left Learn for Compose. */
  onLeave(listener: () => void): () => void;
}
