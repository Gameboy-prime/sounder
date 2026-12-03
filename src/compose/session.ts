/**
 * Session: the Session_State for the page's lifetime.
 *
 * Holds the Composer_State (Message, Conversation_Log, tape) and the per-source TimingConfig
 * and adaptive state, so they survive a screen change and a Compose unmount and remount
 * (Requirement 2.1). The Keyer, the Action_Menu and the press in progress are not here: each
 * controller keeps its own, so a new Compose_Controller starts from an initial Keyer state
 * (Requirement 2.2).
 *
 * In memory only. Plain TypeScript: no React, no DOM, no clock, no timer.
 */

import { defaultTimingConfig, effectiveTiming, resetAdaptive } from "../engine";
// SwitchSource is the engine's own type, the same union as src/input's, so src/compose keeps
// importing only src/engine (src/compose/layering.test.ts).
import type { AdaptiveState, EffectiveTiming, SwitchSource, TimingConfig } from "../engine";
import type { ComposerState } from "./types";

export interface SourceTiming {
  readonly config: TimingConfig;
  readonly adaptive: AdaptiveState | null;
}

export interface Session {
  getComposer(): ComposerState;
  setComposer(next: ComposerState): void;
  /** Creates the default TimingConfig and adaptive state for a source on first use. */
  timing(source: SwitchSource): SourceTiming;
  setAdaptive(source: SwitchSource, adaptive: AdaptiveState | null): void;
  /** effectiveTiming(config, adaptive) for the source. */
  effective(source: SwitchSource): EffectiveTiming;
  /** Called after the Composer_State or an adaptive state changes. Returns an unsubscribe function. */
  subscribe(listener: () => void): () => void;
}

/** The empty Composer_State, the same value as `initialComposerState()`. */
function emptyComposer(): ComposerState {
  return { message: "", log: [], tape: [] };
}

export function createSession(initial?: ComposerState): Session {
  let composer: ComposerState = initial ?? emptyComposer();
  const timings = new Map<SwitchSource, SourceTiming>();
  const effectiveMemo = new Map<SwitchSource, { timing: SourceTiming; effective: EffectiveTiming }>();
  const listeners = new Set<() => void>();

  function notify(): void {
    for (const listener of [...listeners]) listener();
  }

  function timing(source: SwitchSource): SourceTiming {
    let current = timings.get(source);
    if (!current) {
      const config = defaultTimingConfig(source);
      current = { config, adaptive: resetAdaptive(config) };
      timings.set(source, current);
    }
    return current;
  }

  return {
    getComposer: () => composer,
    setComposer(next) {
      if (next === composer) return;
      composer = next;
      notify();
    },
    timing,
    setAdaptive(source, adaptive) {
      const current = timing(source);
      if (current.adaptive === adaptive) return;
      timings.set(source, { config: current.config, adaptive });
      notify();
    },
    effective(source) {
      const current = timing(source);
      const memo = effectiveMemo.get(source);
      if (memo && memo.timing === current) return memo.effective;
      const effective = effectiveTiming(current.config, current.adaptive);
      effectiveMemo.set(source, { timing: current, effective });
      return effective;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
