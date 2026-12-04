/**
 * Carry-over: the message and the conversation log survive the one reload that
 * applies an update. Just before the update, they are written to sessionStorage under
 * `sounder:v1:carry-over`; on the next start they are read once and the key is deleted.
 *
 * sessionStorage, not localStorage, so the words never outlive the tab. Everything here
 * swallows storage errors: a missing or damaged carry-over means the app starts empty, and a
 * failed save means the update still proceeds.
 */

import type { ComposerState, LogEntry } from "../compose";

export const CARRY_OVER_KEY = "sounder:v1:carry-over";
const CARRY_OVER_VERSION = 1;

interface CarryOverEntry {
  readonly text: string;
  readonly spokenAt: number;
}

export interface CarryOver {
  readonly message: string;
  readonly log: readonly CarryOverEntry[];
}

/** JSON `{"v":1,"message":…,"log":[{"text":…,"spokenAt":…}]}`. The tape is not carried. */
export function encodeCarryOver(state: ComposerState): string {
  return JSON.stringify({
    v: CARRY_OVER_VERSION,
    message: state.message,
    log: state.log.map((entry) => ({ text: entry.text, spokenAt: entry.spokenAt })),
  });
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Decodes a carry-over value. Never throws; null for anything that is not a valid version 1 value. */
export function decodeCarryOver(raw: string | null): CarryOver | null {
  if (raw === null) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    // Damaged text carries nothing over; the new version starts with an empty message.
    return null;
  }
  if (!isRecord(value) || value["v"] !== CARRY_OVER_VERSION) return null;
  const message = value["message"];
  const log = value["log"];
  if (typeof message !== "string" || !Array.isArray(log)) return null;
  const entries: CarryOverEntry[] = [];
  for (const entry of log) {
    if (!isRecord(entry)) return null;
    const text = entry["text"];
    const spokenAt = entry["spokenAt"];
    if (typeof text !== "string" || typeof spokenAt !== "number" || !Number.isFinite(spokenAt))
      return null;
    entries.push({ text, spokenAt });
  }
  return { message, log: entries };
}

/**
 * A composer state from a carry-over. `LogEntry.timestamp` is monotonic clock time, which
 * restarts near zero after a reload, so entry `i` of `n` gets `i - n`: all negative, in order,
 * and before anything spoken after the reload. `spokenAt` (wall time, display only) is kept.
 */
export function toComposerState(carry: CarryOver): ComposerState {
  const n = carry.log.length;
  const log: LogEntry[] = carry.log.map((entry, i) => ({
    text: entry.text,
    spokenAt: entry.spokenAt,
    timestamp: i - n,
  }));
  return { message: carry.message, log, tape: [] };
}

/** Reads the carry-over, deletes the key (even when the value is damaged) and decodes it. */
export function takeCarryOver(storage: Storage | null): ComposerState | undefined {
  if (!storage) return undefined;
  let raw: string | null;
  try {
    raw = storage.getItem(CARRY_OVER_KEY);
    if (raw !== null) storage.removeItem(CARRY_OVER_KEY);
  } catch {
    // Blocked storage has nothing to carry over; the session starts empty as on any visit.
    return undefined;
  }
  const carry = decodeCarryOver(raw);
  return carry ? toComposerState(carry) : undefined;
}

/** Writes the carry-over. Never throws. */
export function saveCarryOver(storage: Storage | null, state: ComposerState): void {
  if (!storage) return;
  try {
    storage.setItem(CARRY_OVER_KEY, encodeCarryOver(state));
  } catch {
    // Storage blocked or full: the update still proceeds, because a stale version is worse
    // than losing one unsent message; the message and log are lost.
  }
}

/** sessionStorage, or null when it is missing or access to it throws. */
export function safeSessionStorage(): Storage | null {
  try {
    return typeof sessionStorage === "undefined" ? null : sessionStorage;
  } catch {
    // Some private modes throw on access: the update then simply carries nothing over.
    return null;
  }
}
