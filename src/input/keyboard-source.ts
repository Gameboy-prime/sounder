import type { Clock, EventTarget_, KeyboardConfig, Sink, SwitchId, SwitchingMode } from "./types";
import { defaultKeyboardConfig } from "./types";

export interface KeyboardSource {
  start(): void;
  stop(): void;
  setMode(mode: SwitchingMode): void;
  /** Throws on a config with two equal keys, leaving the previous config in place. */
  setConfig(config: KeyboardConfig): void;
  /** Forgets the press in progress without emitting. The hub calls this after it forces an `up`. */
  reset(): void;
}

interface KeyEventLike {
  code?: unknown;
  repeat?: unknown;
  target?: unknown;
  preventDefault?: () => void;
}

interface ElementLike {
  tagName?: unknown;
  closest?: (selector: string) => unknown;
}

const EDITABLE_TAGS = new Set(["INPUT", "TEXTAREA", "SELECT"]);
const EDITABLE_SELECTOR = '[contenteditable]:not([contenteditable="false"])';

/** Whether a key event came from a text field, where keys belong to the field. */
export function isEditable(target: unknown): boolean {
  if (typeof target !== "object" || target === null) return false;
  const element = target as ElementLike;
  if (typeof element.tagName === "string" && EDITABLE_TAGS.has(element.tagName.toUpperCase())) {
    return true;
  }
  return typeof element.closest === "function" && element.closest(EDITABLE_SELECTOR) != null;
}

function validate(config: KeyboardConfig): void {
  const { primaryKey, dotKey, dashKey } = config;
  if (primaryKey === dotKey || primaryKey === dashKey || dotKey === dashKey) {
    throw new Error(
      `Keyboard keys must all differ, got primary "${primaryKey}", dot "${dotKey}", dash "${dashKey}".`,
    );
  }
}

function sameConfig(a: KeyboardConfig, b: KeyboardConfig): boolean {
  return a.primaryKey === b.primaryKey && a.dotKey === b.dotKey && a.dashKey === b.dashKey;
}

export function createKeyboardSource(
  target: EventTarget_,
  clock: Clock,
  sink: Sink,
  options?: { mode?: SwitchingMode; config?: KeyboardConfig },
): KeyboardSource {
  let mode: SwitchingMode = options?.mode ?? "one-switch";
  let config: KeyboardConfig = { ...(options?.config ?? defaultKeyboardConfig) };
  validate(config);
  let started = false;
  let inProgress: { code: string; switchId: SwitchId } | null = null;

  function resolve(code: string): SwitchId | null {
    if (mode === "one-switch") return code === config.primaryKey ? "primary" : null;
    if (code === config.dotKey) return "dot";
    if (code === config.dashKey) return "dash";
    return null;
  }

  function emit(type: "down" | "up", switchId: SwitchId): void {
    sink({ type, switchId, source: "keyboard", timestamp: clock.now() });
  }

  function flush(): void {
    if (inProgress) {
      const { switchId } = inProgress;
      inProgress = null;
      emit("up", switchId);
    }
  }

  const onKeyDown = (raw: unknown): void => {
    const event = raw as KeyEventLike;
    if (typeof event.code !== "string" || isEditable(event.target)) return;
    const switchId = resolve(event.code);
    if (switchId === null) return;
    event.preventDefault?.();
    if (event.repeat === true) return;
    if (inProgress) {
      // A fresh press of the key already down means its keyup was lost. End the old press first.
      if (inProgress.code !== event.code) return;
      flush();
    }
    inProgress = { code: event.code, switchId };
    emit("down", switchId);
  };

  const onKeyUp = (raw: unknown): void => {
    const event = raw as KeyEventLike;
    if (typeof event.code !== "string") return;
    // The keyup that releases a press in flight is never dropped, wherever focus has moved to.
    const releases = inProgress !== null && inProgress.code === event.code;
    const editable = isEditable(event.target);
    if (editable && !releases) return;
    if (!releases && resolve(event.code) === null) return;
    if (!editable) event.preventDefault?.();
    if (releases) flush();
  };

  return {
    start() {
      if (started) return;
      started = true;
      target.addEventListener("keydown", onKeyDown);
      target.addEventListener("keyup", onKeyUp);
    },
    stop() {
      if (!started) return;
      started = false;
      target.removeEventListener("keydown", onKeyDown);
      target.removeEventListener("keyup", onKeyUp);
      inProgress = null;
    },
    setMode(next) {
      if (next === mode) return;
      flush();
      mode = next;
    },
    setConfig(next) {
      validate(next);
      if (sameConfig(next, config)) return;
      flush();
      config = { ...next };
    },
    reset() {
      inProgress = null;
    },
  };
}
