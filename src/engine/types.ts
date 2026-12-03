/**
 * Shared types for the Morse engine.
 *
 * "Time is injected." Nothing here calls Date.now(), performance.now() or
 * setTimeout. All timestamps arrive as parameters.
 *
 * No imports from outside src/engine/. No DOM. No React.
 */

// ---------------------------------------------------------------------------
// Primitives
// ---------------------------------------------------------------------------

/** A dot or a dash. A dot is 1 unit; a dash is 3 units. */
export type Element = "dot" | "dash";

/** What a press resolves to once the switch is released. */
export type PressResult = Element | "long-hold" | "ignored";

/**
 * The input device delivering press events.
 * Each source has its own TimingConfig and AdaptiveState.
 */
export type SwitchSource = "keyboard" | "pointer" | "gamepad" | "blink";

// ---------------------------------------------------------------------------
// Codec types
// ---------------------------------------------------------------------------

/**
 * The five special Morse sequences that trigger an editor action rather than
 * producing a printable character. All values are prefixed with "cmd:" so
 * callers can narrow with a simple startsWith("cmd:") check.
 */
export type CommandCode =
  | "cmd:space"
  | "cmd:delete-char"
  | "cmd:delete-word"
  | "cmd:speak"
  | "cmd:alarm";

/**
 * The result of decoding an Element sequence.
 * - `character`: a printable character (letter, digit, or punctuation)
 * - `command`: one of the five command codes
 * - `no-match`: the sequence is not in the table; should be treated as rejected
 */
export type DecodeResult =
  | { kind: "character"; value: string }
  | { kind: "command"; value: CommandCode }
  | { kind: "no-match" };

// ---------------------------------------------------------------------------
// Timing configuration
// ---------------------------------------------------------------------------

/**
 * Timing configuration injected into the engine.
 * All fields are in milliseconds or dimensionless units.
 * Pass a clamped config (see clampTimingConfig) to engine functions.
 */
export interface TimingConfig {
  /**
   * Base unit in milliseconds. A dot is 1 unit, a dash is 3.
   * Formula: 1200 / wpm (PARIS standard).
   * Default: 240 ms (5 wpm). Valid range: [60, 1200].
   */
  unitMs: number;

  /**
   * Dot/dash threshold expressed as a multiple of unitMs.
   * Presses shorter than this threshold are dots; longer are dashes.
   * Default: 2 units. Valid range: (0, longHoldThresholdUnits).
   * The adaptive module overwrites this via AdaptiveState.threshold.
   */
  dotDashThresholdUnits: number;

  /**
   * Long-hold threshold expressed as a multiple of unitMs.
   * Presses at or longer than this duration emit a long-hold output.
   * Default: 7 units. Valid range: [4, 20].
   */
  longHoldThresholdUnits: number;

  /**
   * Letter pause threshold expressed as a multiple of unitMs.
   * After this silence the current element sequence is committed as a character.
   * Default: 4 units. Valid range: [2, 12].
   */
  letterPauseUnits: number;

  /**
   * Word pause threshold expressed as a multiple of unitMs.
   * After this silence (following a letter pause) a space is inserted.
   * null disables the word pause entirely.
   * Default: 9 units. Valid range: [6, 30], or null.
   */
  wordPauseUnits: number | null;

  /**
   * Minimum intentional press duration in milliseconds.
   * Presses shorter than this are classified as "ignored" (bounce/tremor filter).
   * Default: 30 ms (keyboard/pointer/gamepad), 250 ms (blink).
   * Valid range: [0, 500].
   */
  minimumPressMs: number;
}

// ---------------------------------------------------------------------------
// Keyer types
// ---------------------------------------------------------------------------

/**
 * Events consumed by the keyer reducer.
 * Every event carries a timestamp in milliseconds (injected by the caller;
 * never from Date.now() or performance.now()).
 * The optional switchId is used in two-switch mode to identify which switch
 * produced the event.
 */
export type KeyerEvent =
  | { type: "down"; timestamp: number; switchId?: string }
  | { type: "up"; timestamp: number; switchId?: string }
  | { type: "tick"; timestamp: number; switchId?: string };

/**
 * Outputs emitted by the keyer reducer.
 *
 * - `element`: emitted immediately on the "up" event for every dot or dash press,
 *              carrying the element and the full sequence accumulated so far.
 * - `character`: emitted after a letter pause; value is the decoded character.
 * - `space`: emitted after a word pause, only directly after a character.
 *
 * Timestamps: `element` and `long-hold` carry the time of the "up" event.
 * `character`, `command` and `rejected` committed by a pause carry the moment
 * the letter pause ran out (last up + letter pause); `space` carries the
 * moment the word pause ran out. A commit forced by a long hold carries the
 * long hold's "up" time.
 * - `command`: emitted when the sequence matches a command code.
 * - `long-hold`: emitted when a press exceeds the long-hold threshold.
 * - `rejected`: emitted when the sequence matches no table entry; carries the
 *               discarded sequence so the UI can display it (e.g. struck through on the tape).
 */
export type KeyerOutput =
  | { type: "element"; value: Element; sequence: readonly Element[]; timestamp: number }
  | { type: "character"; value: string; timestamp: number }
  | { type: "space"; timestamp: number }
  | { type: "command"; value: CommandCode; timestamp: number }
  | { type: "long-hold"; timestamp: number }
  | { type: "rejected"; sequence: readonly Element[]; timestamp: number };

/**
 * State of the keyer reducer. This is a plain serialisable record.
 * The keyer never mutates state; it returns a new record on every reduce call.
 */
export interface KeyerState {
  /** Current phase of the keyer state machine. */
  readonly phase: "idle" | "down" | "gap";
  /** Elements accumulated since the last committed character. */
  readonly sequence: readonly Element[];
  /** Timestamp of the most recent "up" event (ms), or 0 if none yet. */
  readonly lastUpTime: number;
  /** Timestamp of the most recent "down" event (ms), or 0 if none yet. */
  readonly lastDownTime: number;
  /**
   * True when a timing-driven space may be emitted on the next word pause.
   * Armed only by a character commit; cleared by anything else (command,
   * rejected, long-hold, or new press). This single flag replaces the old
   * messageHasContent + spaceEmitted pair and prevents a space after
   * commands, rejected sequences, or long-holds.
   */
  readonly spaceArmed: boolean;
  /** Whether two-switch mode is active. */
  readonly twoSwitch: boolean;
  /**
   * In two-switch mode: the switchId that maps to "dot".
   * Any other non-null switchId maps to "dash".
   * null means two-switch mode is not configured.
   */
  readonly dotSwitchId: string | null;
}

// ---------------------------------------------------------------------------
// Adaptive timing types
// ---------------------------------------------------------------------------

/**
 * State of the adaptive timing module for one switch source.
 * The adaptive module keeps one of these per source; the caller owns it.
 *
 * history: press durations in ms (insertion order, most recent last).
 *          Only dot and dash presses are recorded; ignored and long-hold are excluded.
 *          Length is at most MAX_HISTORY (20).
 * unitEstimate: the estimated base unit (= estimated dot duration) in ms,
 *               clamped to [60, 1200].
 * threshold: the dot/dash classification threshold in ms, the geometric mean of
 *            the dot-cluster median and the dash-cluster median.
 * calibrated: false until a split has been accepted.
 */
export interface AdaptiveState {
  readonly history: readonly number[];
  readonly unitEstimate: number;
  readonly threshold: number;
  /**
   * True once a dot/dash split has been accepted. Until then the engine uses
   * the configured timings and ignores unitEstimate and threshold.
   */
  readonly calibrated: boolean;
}

// ---------------------------------------------------------------------------
// Scan types
// ---------------------------------------------------------------------------

/**
 * State of the scan reducer. Tracks the highlighted item in a menu list.
 * index is always in [0, listLength − 1], or 0 for an empty list.
 */
export interface ScanState {
  /** Number of items in the current list. */
  readonly listLength: number;
  /** Index of the currently highlighted item. */
  readonly index: number;
}

/** Actions the scan reducer accepts. */
export type ScanEvent =
  | { type: "next" }
  | { type: "choose" }
  | { type: "back" };

/** Output of the scan reducer. */
export interface ScanResult {
  state: ScanState;
  /** Set when "choose" fires; holds the highlighted index. */
  chosen?: number;
  /** True when "back" fires. */
  back?: boolean;
}
