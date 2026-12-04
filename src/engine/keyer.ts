/**
 * Keyer reducer.
 * Kept in one file over 300 lines: it is one state machine, and its timing rules are pinned
 * together by the engine's property tests.
 *
 * A pure reducer over {down, up, tick} events that:
 *   - classifies press durations into dots, dashes, long-holds, and ignored
 *   - accumulates elements into sequences
 *   - commits sequences as characters, commands, or rejected outputs after a letter pause
 *   - emits a timing-driven space after a word pause
 *   - supports two-switch mode (one switch always dot, one always dash)
 *   - wires adaptive timing into every classification and pause check via effectiveTiming
 *
 * Space logic (spaceArmed flag):
 *   - Armed only when a character is committed.
 *   - Cleared by any non-character commit (command, rejected, long-hold) and
 *     by any new down event.
 *   - This prevents a timing space after a command, rejected sequence, or
 *     long-hold, and prevents two consecutive spaces.
 *
 * Ignored-press fix:
 *   - A press shorter than minimumPressMs leaves lastUpTime and all pending
 *     state exactly as they were, so a tremor bounce does not delay letter commit.
 *
 * Totality is guaranteed by exhaustive case coverage, not by a catch-all handler.
 * No DOM, no React, no external imports, no randomness, no clocks.
 */

import type {
  KeyerState,
  KeyerEvent,
  KeyerOutput,
  TimingConfig,
  AdaptiveState,
  Element,
} from "./types.js";
import { decode } from "./codec.js";
import { classifyPress } from "./classifier.js";
import { updateAdaptive } from "./adaptive.js";
import { effectiveTiming } from "./effective-timing.js";

// ---------------------------------------------------------------------------
// Initial state helper
// ---------------------------------------------------------------------------

/** Return a fresh KeyerState (message not yet started). */
export function initialKeyerState(options?: {
  twoSwitch?: boolean;
  dotSwitchId?: string;
}): KeyerState {
  return {
    phase: "idle",
    sequence: [],
    lastUpTime: 0,
    lastDownTime: 0,
    spaceArmed: false,
    twoSwitch: options?.twoSwitch ?? false,
    dotSwitchId: options?.dotSwitchId ?? null,
  };
}

// ---------------------------------------------------------------------------
// Reducer
// ---------------------------------------------------------------------------

export interface KeyerReducerResult {
  state: KeyerState;
  outputs: readonly KeyerOutput[];
  /** Updated adaptive state, or the same reference if unchanged. */
  adaptive: AdaptiveState | null;
}

/**
 * Process one KeyerEvent.
 *
 * @param state    Current keyer state.
 * @param event    The event to process.
 * @param config   Clamped timing configuration.
 * @param adaptive Current adaptive state, or null if adaptation is disabled.
 */
export function reduce(
  state: KeyerState,
  event: KeyerEvent,
  config: TimingConfig,
  adaptive: AdaptiveState | null,
): KeyerReducerResult {
  const timing = effectiveTiming(config, adaptive);

  switch (event.type) {
    case "down":
      return handleDown(state, event, timing, adaptive);
    case "up":
      return handleUp(state, event, timing, config, adaptive);
    case "tick":
      return handleTick(state, event, timing, adaptive);
  }
}

// ---------------------------------------------------------------------------
// Event handlers
// ---------------------------------------------------------------------------

function handleDown(
  state: KeyerState,
  event: KeyerEvent & { type: "down" },
  timing: ReturnType<typeof effectiveTiming>,
  adaptive: AdaptiveState | null,
): KeyerReducerResult {
  // Double-down: ignore entirely; preserve all state
  if (state.phase === "down") {
    return { state, outputs: [], adaptive };
  }

  // If we were in a gap (or idle-but-armed), run gap-check to commit any
  // pending sequence and possibly fire a word pause before the new press.
  let preState = state;
  let preOutputs: KeyerOutput[] = [];
  let preAdaptive = adaptive;

  if (state.phase === "gap" || (state.phase === "idle" && state.spaceArmed)) {
    const gapResult = checkGap(state, event.timestamp, timing, adaptive);
    preState = gapResult.state;
    preOutputs = [...gapResult.outputs];
    preAdaptive = gapResult.adaptive;
  }

  const nextState: KeyerState = {
    ...preState,
    phase: "down",
    lastDownTime: event.timestamp,
    // spaceArmed is deliberately untouched here. Whether this press is real or
    // a bounce is only known on "up"; a bounce must not disarm the word space.
  };

  return { state: nextState, outputs: preOutputs, adaptive: preAdaptive };
}

function handleUp(
  state: KeyerState,
  event: KeyerEvent & { type: "up" },
  timing: ReturnType<typeof effectiveTiming>,
  config: TimingConfig,
  adaptive: AdaptiveState | null,
): KeyerReducerResult {
  // Unmatched up — ignore, leave everything unchanged
  if (state.phase !== "down") {
    return { state, outputs: [], adaptive };
  }

  const durationMs = event.timestamp - state.lastDownTime;

  // Classify the press using effective timing thresholds.
  // In one-switch mode, use the full classify function.
  // In two-switch mode, switch identity overrides dot/dash (minimum press and
  // long-hold still use timing thresholds).
  let pressResult = classifyPress(durationMs, timing);

  if (state.twoSwitch) {
    if (pressResult !== "ignored" && pressResult !== "long-hold") {
      pressResult =
        event.switchId !== undefined && event.switchId === state.dotSwitchId ? "dot" : "dash";
    }
  }

  // ── ignored ──────────────────────────────────────────────────────────────
  // An ignored press must leave timing and pending state exactly as they were.
  // lastUpTime is NOT updated, so a tremor bounce does not delay a letter
  // commit. The phase returns to what it was before the bounce: "gap" if a
  // sequence is pending or a space is armed, otherwise "idle".
  if (pressResult === "ignored") {
    return {
      state: {
        ...state,
        phase: state.sequence.length > 0 || state.spaceArmed ? "gap" : "idle",
      },
      outputs: [],
      adaptive,
    };
  }

  // ── long-hold ─────────────────────────────────────────────────────────────
  if (pressResult === "long-hold") {
    const commitOutputs: KeyerOutput[] = [];
    let ms = state;

    // Commit any pending sequence first
    if (state.sequence.length > 0) {
      const committed = commitSequence(state.sequence, event.timestamp);
      commitOutputs.push(...committed.outputs);
      ms = {
        ...state,
        sequence: [],
        // A commit sets spaceArmed only for character commits; long-hold
        // is about to clear it anyway, so we just clear unconditionally.
        spaceArmed: false,
      };
    }

    commitOutputs.push({ type: "long-hold", timestamp: event.timestamp });

    return {
      state: { ...ms, phase: "idle", sequence: [], spaceArmed: false },
      outputs: commitOutputs,
      adaptive,
    };
  }

  // ── dot or dash ───────────────────────────────────────────────────────────
  const element = pressResult as Element;
  const newSequence = [...state.sequence, element];

  const outputs: KeyerOutput[] = [
    {
      type: "element",
      value: element,
      sequence: newSequence,
      timestamp: event.timestamp,
    },
  ];

  // Update adaptive (only dot/dash presses enter the history)
  let newAdaptive = adaptive;
  if (adaptive !== null) {
    newAdaptive = updateAdaptive(adaptive, durationMs, config, true);
  }

  return {
    state: {
      ...state,
      phase: "gap",
      sequence: newSequence,
      lastUpTime: event.timestamp,
      // An accepted press disarms the timing space; only a character commit
      // arms it again.
      spaceArmed: false,
    },
    outputs,
    adaptive: newAdaptive,
  };
}

function handleTick(
  state: KeyerState,
  event: KeyerEvent & { type: "tick" },
  timing: ReturnType<typeof effectiveTiming>,
  adaptive: AdaptiveState | null,
): KeyerReducerResult {
  if (state.phase === "gap") {
    return checkGap(state, event.timestamp, timing, adaptive);
  }
  // idle + spaceArmed: waiting for word pause after a character commit
  if (state.phase === "idle" && state.spaceArmed) {
    return checkGap(state, event.timestamp, timing, adaptive);
  }
  return { state, outputs: [], adaptive };
}

// ---------------------------------------------------------------------------
// Gap check
// ---------------------------------------------------------------------------

interface GapCheckResult {
  state: KeyerState;
  outputs: KeyerOutput[];
  adaptive: AdaptiveState | null;
}

function checkGap(
  state: KeyerState,
  timestamp: number,
  timing: ReturnType<typeof effectiveTiming>,
  adaptive: AdaptiveState | null,
): GapCheckResult {
  const gapMs = timestamp - state.lastUpTime;
  const outputs: KeyerOutput[] = [];
  let current = state;

  // ── Letter pause: commit pending sequence ─────────────────────────────────
  // Commit and space outputs carry the moment the pause ran out, not the time
  // of the event that noticed it. That keeps outputs independent of how often
  // the caller ticks and of any bounce that arrives during the pause.
  if (current.phase === "gap" && gapMs >= timing.letterPauseMs && current.sequence.length > 0) {
    const committed = commitSequence(current.sequence, state.lastUpTime + timing.letterPauseMs);
    outputs.push(...committed.outputs);
    current = {
      ...current,
      sequence: [],
      phase: "gap", // stay in gap so the word-pause check can run
      // Arm space only on a character commit, and only while word pause is
      // on: re-enabling word pause never adds a space for an earlier pause.
      spaceArmed: committed.setsContent && timing.wordPauseMs !== null,
    };
  }

  // ── Word pause: emit space ────────────────────────────────────────────────
  // Only fire if spaceArmed (i.e. a character was the most recent commit)
  // and there is no pending sequence.
  if (
    timing.wordPauseMs !== null &&
    current.spaceArmed &&
    current.sequence.length === 0 &&
    gapMs >= timing.wordPauseMs
  ) {
    outputs.push({ type: "space", timestamp: state.lastUpTime + timing.wordPauseMs });
    current = { ...current, spaceArmed: false };
  }

  return { state: current, outputs, adaptive };
}

// ---------------------------------------------------------------------------
// Sequence commitment
// ---------------------------------------------------------------------------

interface CommitResult {
  outputs: KeyerOutput[];
  /** True only when the commit produced a character (not command or rejected). */
  setsContent: boolean;
}

function commitSequence(sequence: readonly Element[], timestamp: number): CommitResult {
  const decoded = decode([...sequence]);
  const outputs: KeyerOutput[] = [];
  let setsContent = false;

  if (decoded.kind === "character") {
    outputs.push({ type: "character", value: decoded.value, timestamp });
    setsContent = true;
  } else if (decoded.kind === "command") {
    outputs.push({ type: "command", value: decoded.value, timestamp });
  } else {
    outputs.push({ type: "rejected", sequence: [...sequence], timestamp });
  }

  return { outputs, setsContent };
}
