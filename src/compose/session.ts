/**
 * Session: what the page keeps for its whole lifetime.
 *
 * Holds the composer state (message, conversation log, tape) and the per-source timing
 * configuration and adaptive state, so they survive a screen change and a Compose unmount and
 * remount. The keyer, the action menu and the press in progress are not here: each controller
 * keeps its own, so a new Compose controller never inherits half a letter.
 *
 * In memory only. Plain TypeScript: no React, no DOM, no clock, no timer.
 */

import { defaultTimingConfig, effectiveTiming, keyerReduce, resetAdaptive } from "../engine";
// SwitchSource is the engine's own type, the same union as src/input's, so src/compose keeps
// importing only src/engine (src/compose/layering.test.ts).
import type {
  AdaptiveState,
  EffectiveTiming,
  KeyerEvent,
  KeyerOutput,
  KeyerState,
  SwitchSource,
  TimingConfig,
} from "../engine";
import type { ComposerState } from "./types";

interface SourceTiming {
  readonly config: TimingConfig;
  readonly adaptive: AdaptiveState | null;
}

export interface Session {
  getComposer(): ComposerState;
  setComposer(next: ComposerState): void;
  /** Creates the configured TimingConfig and adaptive state for a source on first use. */
  timing(source: SwitchSource): SourceTiming;
  setAdaptive(source: SwitchSource, adaptive: AdaptiveState | null): void;
  /** effectiveTiming(config, adaptive) for the source. */
  effective(source: SwitchSource): EffectiveTiming;
  /**
   * The configured timing from Settings, the same for every source. Learned timing is kept;
   * call `resetAdaptiveAll` when the unit changes.
   */
  setTimingConfig(config: TimingConfig): void;
  /** Off empties the adaptive state of every source, so the configured timing is in force. */
  setAdaptiveEnabled(on: boolean): void;
  /** Starts learning again from the configured timing, for every source. */
  resetAdaptiveAll(): void;
  /** The adaptive state of every source, so a timing check can put it back on Undo. */
  snapshotAdaptive(): AdaptiveSnapshot;
  restoreAdaptive(snapshot: AdaptiveSnapshot): void;
  /** Called after the composer state or an adaptive state changes. Returns an unsubscribe function. */
  subscribe(listener: () => void): () => void;
}

export type AdaptiveSnapshot = ReadonlyMap<SwitchSource, AdaptiveState | null>;

/**
 * One keyer step with the session's timing for the source: the keyer reads the presses with
 * what the session has learned, and what it learns from this press goes back to the session.
 * Every screen that keys Morse goes through here, so they all learn the operator's rhythm the
 * same way.
 */
export function keyWithSession(
  session: Pick<Session, "timing" | "setAdaptive">,
  keyer: KeyerState,
  event: KeyerEvent,
  source: SwitchSource,
): { readonly keyer: KeyerState; readonly outputs: readonly KeyerOutput[] } {
  const timing = session.timing(source);
  const result = keyerReduce(keyer, event, timing.config, timing.adaptive);
  session.setAdaptive(source, result.adaptive);
  return { keyer: result.state, outputs: result.outputs };
}

/** The empty composer state, the same value as `initialComposerState()`. */
function emptyComposer(): ComposerState {
  return { message: "", log: [], tape: [] };
}

export function createSession(initial?: ComposerState): Session {
  let composer: ComposerState = initial ?? emptyComposer();
  const timings = new Map<SwitchSource, SourceTiming>();
  const effectiveMemo = new Map<
    SwitchSource,
    { timing: SourceTiming; effective: EffectiveTiming }
  >();
  const listeners = new Set<() => void>();
  /** Null until Settings applies its timing: each source then starts from its own defaults. */
  let configured: TimingConfig | null = null;
  let adaptiveEnabled = true;

  function notify(): void {
    for (const listener of [...listeners]) listener();
  }

  function freshAdaptive(config: TimingConfig): AdaptiveState | null {
    return adaptiveEnabled ? resetAdaptive(config) : null;
  }

  function timing(source: SwitchSource): SourceTiming {
    let current = timings.get(source);
    if (!current) {
      const config = configured ?? defaultTimingConfig(source);
      current = { config, adaptive: freshAdaptive(config) };
      timings.set(source, current);
    }
    return current;
  }

  /** Replaces every known source's timing with `update(current)` and notifies once. */
  function updateAll(update: (current: SourceTiming) => SourceTiming): void {
    for (const [source, current] of timings) timings.set(source, update(current));
    notify();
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
    setTimingConfig(config) {
      configured = config;
      updateAll((current) => ({ config, adaptive: current.adaptive }));
    },
    setAdaptiveEnabled(on) {
      if (on === adaptiveEnabled) return;
      adaptiveEnabled = on;
      updateAll((current) => ({ config: current.config, adaptive: freshAdaptive(current.config) }));
    },
    resetAdaptiveAll() {
      updateAll((current) => ({ config: current.config, adaptive: freshAdaptive(current.config) }));
    },
    snapshotAdaptive() {
      return new Map([...timings].map(([source, current]) => [source, current.adaptive]));
    },
    restoreAdaptive(snapshot) {
      for (const [source, adaptive] of snapshot) {
        timings.set(source, { config: timing(source).config, adaptive });
      }
      notify();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
