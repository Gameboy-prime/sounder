/**
 * Reads keys the switch hub does not deliver, for key capture and the switch check. Each key's
 * down and up are reported with timestamps from the injected clock; auto-repeat is ignored, so
 * a held key is one press (one-switch.md rule 8).
 *
 * Listening starts with `start` and ends with `stop`, so no key is read outside those steps.
 */

import type { Clock, EventTarget_ } from "../../input";
import type { RawKeySource } from "../shared/switch-presses";

export interface RawKeyReader extends RawKeySource {
  start(): void;
  stop(): void;
}

type RawKeyHandlers = Parameters<RawKeySource["subscribe"]>[0];

interface KeyLike {
  code?: unknown;
  repeat?: unknown;
}

export function createRawKeyReader(target: EventTarget_, clock: Clock): RawKeyReader {
  const down = new Map<string, number>();
  const subscribers = new Set<RawKeyHandlers>();
  let listening = false;

  const onKeyDown = (raw: unknown): void => {
    // The target delivers DOM keyboard events; only `code` and `repeat` are read, and both
    // are checked before use.
    const event = raw as KeyLike;
    if (typeof event.code !== "string" || event.repeat === true || down.has(event.code)) return;
    const at = clock.now();
    down.set(event.code, at);
    for (const handlers of [...subscribers]) handlers.onDown(event.code, at);
  };

  const onKeyUp = (raw: unknown): void => {
    const event = raw as KeyLike;
    if (typeof event.code !== "string") return;
    const started = down.get(event.code);
    if (started === undefined) return;
    down.delete(event.code);
    const at = clock.now();
    for (const handlers of [...subscribers]) handlers.onUp(event.code, at - started, at);
  };

  return {
    subscribe(handlers) {
      subscribers.add(handlers);
      return () => {
        subscribers.delete(handlers);
      };
    },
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
  };
}
