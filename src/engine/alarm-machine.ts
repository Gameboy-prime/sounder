/**
 * Alarm_Machine: a total reducer that decides what the switch does while the Alarm is raised.
 *
 * Events are raise, down, up, tick, cancel-press and stop-button, each with a timestamp. While the
 * Alarm is active, every switch event is consumed, and only a press that went down during the
 * Alarm and is held for its Effective_Long_Hold stops it. The Effective_Long_Hold arrives with each
 * down event; the machine holds no timing value of its own (Requirement 22.5).
 *
 * States:
 *   idle      no Alarm; switch events pass through to the screen (consumed = false)
 *   active    the Alarm is raised; press is none, pre-alarm (down before the raise) or live
 *   draining  the Alarm has stopped while a press is still down; that press's up is swallowed
 *
 * Total: any event in any state returns a valid state, including unmatched ups, repeated downs,
 * equal or decreasing timestamps and non-finite timing values. A press is live only when its
 * `longHoldMs` is finite and positive. "Unchanged" transitions return the same state object.
 *
 * No DOM, no React, no clock, no timers, no randomness. The caller schedules ticks.
 */

export type AlarmPress =
  | { readonly kind: "none" }
  | { readonly kind: "pre-alarm" }
  | { readonly kind: "live"; readonly downAt: number; readonly longHoldMs: number };

export type AlarmState =
  | { readonly kind: "idle" }
  | { readonly kind: "active"; readonly press: AlarmPress }
  | { readonly kind: "draining" };

export type AlarmEvent =
  | { readonly type: "raise"; readonly timestamp: number; readonly pressInProgress: boolean }
  | { readonly type: "down"; readonly timestamp: number; readonly longHoldMs: number }
  | { readonly type: "up"; readonly timestamp: number }
  | { readonly type: "tick"; readonly timestamp: number }
  | { readonly type: "cancel-press"; readonly timestamp: number }
  | { readonly type: "stop-button"; readonly timestamp: number };

export type AlarmOutput =
  | { readonly type: "raised" }
  | { readonly type: "stopped"; readonly by: "long-hold" | "stop-button" }
  | { readonly type: "up-consumed" };

export interface AlarmResult {
  readonly state: AlarmState;
  readonly outputs: readonly AlarmOutput[];
  /** True when the event is a switch event (down, up, cancel-press) that must not reach a screen. */
  readonly consumed: boolean;
}

const IDLE: AlarmState = Object.freeze({ kind: "idle" });
const DRAINING: AlarmState = Object.freeze({ kind: "draining" });
const NO_PRESS: AlarmPress = Object.freeze({ kind: "none" });
const PRE_ALARM: AlarmPress = Object.freeze({ kind: "pre-alarm" });
const ACTIVE_NO_PRESS: AlarmState = Object.freeze({ kind: "active", press: NO_PRESS });
const ACTIVE_PRE_ALARM: AlarmState = Object.freeze({ kind: "active", press: PRE_ALARM });

const RAISED: readonly AlarmOutput[] = Object.freeze([Object.freeze({ type: "raised" })]);
const STOPPED_BY_HOLD: readonly AlarmOutput[] = Object.freeze([
  Object.freeze({ type: "stopped", by: "long-hold" }),
]);
const STOPPED_BY_BUTTON: readonly AlarmOutput[] = Object.freeze([
  Object.freeze({ type: "stopped", by: "stop-button" }),
]);
const UP_CONSUMED: readonly AlarmOutput[] = Object.freeze([Object.freeze({ type: "up-consumed" })]);
const NONE: readonly AlarmOutput[] = Object.freeze([]);

export const initialAlarmState: AlarmState = IDLE;

function result(
  state: AlarmState,
  outputs: readonly AlarmOutput[],
  consumed: boolean,
): AlarmResult {
  return { state, outputs, consumed };
}

/** True when a press with this long hold can stop the Alarm. */
function isUsableLongHold(longHoldMs: number): boolean {
  return Number.isFinite(longHoldMs) && longHoldMs > 0;
}

/** True when the live press has reached its long hold at `now`. A negative or NaN elapsed time never has. */
function reached(press: Extract<AlarmPress, { kind: "live" }>, now: number): boolean {
  return now - press.downAt >= press.longHoldMs;
}

function reduceIdle(state: AlarmState, event: AlarmEvent): AlarmResult {
  switch (event.type) {
    case "raise":
      return result(event.pressInProgress ? ACTIVE_PRE_ALARM : ACTIVE_NO_PRESS, RAISED, false);
    case "down":
    case "up":
    case "cancel-press":
    case "tick":
    case "stop-button":
      return result(state, NONE, false);
  }
}

function reduceActive(
  state: Extract<AlarmState, { kind: "active" }>,
  event: AlarmEvent,
): AlarmResult {
  const press = state.press;
  switch (event.type) {
    case "raise":
      return result(state, NONE, false);
    case "down":
      if (press.kind !== "none") return result(state, NONE, true);
      if (!isUsableLongHold(event.longHoldMs)) return result(state, NONE, true);
      return result(
        {
          kind: "active",
          press: { kind: "live", downAt: event.timestamp, longHoldMs: event.longHoldMs },
        },
        NONE,
        true,
      );
    case "tick":
      if (press.kind === "live" && reached(press, event.timestamp))
        return result(DRAINING, STOPPED_BY_HOLD, false);
      return result(state, NONE, false);
    case "up":
      // A missed frame: the release itself can be the moment the long hold is reached.
      if (press.kind === "live" && reached(press, event.timestamp))
        return result(IDLE, STOPPED_BY_HOLD, true);
      return result(press.kind === "none" ? state : ACTIVE_NO_PRESS, NONE, true);
    case "cancel-press":
      return result(press.kind === "none" ? state : ACTIVE_NO_PRESS, NONE, true);
    case "stop-button":
      return result(press.kind === "none" ? IDLE : DRAINING, STOPPED_BY_BUTTON, false);
  }
}

function reduceDraining(state: AlarmState, event: AlarmEvent): AlarmResult {
  switch (event.type) {
    case "up":
      return result(IDLE, UP_CONSUMED, true);
    case "cancel-press":
      return result(IDLE, NONE, true);
    case "down":
      return result(state, NONE, true);
    case "raise":
      // The stopping press is still down, so it is a pre-alarm press of the new Alarm.
      return result(ACTIVE_PRE_ALARM, RAISED, false);
    case "tick":
    case "stop-button":
      return result(state, NONE, false);
  }
}

/** Applies one event. Total over every state and event. */
export function alarmReduce(state: AlarmState, event: AlarmEvent): AlarmResult {
  switch (state.kind) {
    case "idle":
      return reduceIdle(state, event);
    case "active":
      return reduceActive(state, event);
    case "draining":
      return reduceDraining(state, event);
  }
}

/** Milliseconds the live press has been held at `now`, or null when no live press. */
export function alarmHoldElapsed(state: AlarmState, now: number): number | null {
  if (state.kind !== "active" || state.press.kind !== "live") return null;
  return now - state.press.downAt;
}
