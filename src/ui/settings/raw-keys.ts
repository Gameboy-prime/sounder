/**
 * Reads keys the switch hub does not deliver, for Key_Capture and the keying and key checks
 * (Requirements 14 and 15). Each key's down and up are reported with timestamps from the
 * injected Clock; auto-repeat is ignored, so a held key is one press (one-switch.md rule 8).
 *
 * Listening starts with `start` and ends with `stop`, so no key is read outside those steps.
 */

import type { Clock, EventTarget_ } from "../../input";

export interface RawKeyHandlers {
  /** A key went down. */
  onDown(code: string, at: number): void;
  /** A key came up after `durationMs`. */
  onUp(code: string, durationMs: number, at: number): void;
}

export interface RawKeyReader {
  start(): void;
  stop(): void;
  /** True while at least one read key is down. */
  isDown(): boolean;
}

interface KeyLike {
  code?: unknown;
  repeat?: unknown;
}

export function createRawKeyReader(
  target: EventTarget_,
  clock: Clock,
  handlers: RawKeyHandlers,
): RawKeyReader {
  const down = new Map<string, number>();
  let listening = false;

  const onKeyDown = (raw: unknown): void => {
    const event = raw as KeyLike;
    if (typeof event.code !== "string" || event.repeat === true || down.has(event.code)) return;
    const at = clock.now();
    down.set(event.code, at);
    handlers.onDown(event.code, at);
  };

  const onKeyUp = (raw: unknown): void => {
    const event = raw as KeyLike;
    if (typeof event.code !== "string") return;
    const started = down.get(event.code);
    if (started === undefined) return;
    down.delete(event.code);
    const at = clock.now();
    handlers.onUp(event.code, at - started, at);
  };

  return {
    start() {
      if (listening) return;
      listening = true;
      target.addEventListener("keydown", onKeyDown);
      target.addEventListener("keyup", onKeyUp);
    },
    stop() {
      if (!listening) return;
      listening = false;
      target.removeEventListener("keydown", onKeyDown);
      target.removeEventListener("keyup", onKeyUp);
      down.clear();
    },
    isDown: () => down.size > 0,
  };
}
