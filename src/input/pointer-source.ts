import type { Clock, EventTarget_, Sink, SwitchId } from "./types";

export interface PointerSource {
  start(): void;
  stop(): void;
  /** Forgets the press in progress without emitting. The hub calls this after it forces an `up`. */
  reset(): void;
}

interface SwitchElementLike {
  getAttribute?: (name: string) => string | null;
  setPointerCapture?: (pointerId: number) => void;
}

interface TargetLike {
  closest?: (selector: string) => unknown;
}

interface PointerEventLike {
  target?: unknown;
  pointerId?: unknown;
  pointerType?: unknown;
  button?: unknown;
  preventDefault?: () => void;
}

const SWITCH_TARGET_SELECTOR = "[data-switch-target]";

function findSwitchTarget(target: unknown): SwitchElementLike | null {
  if (typeof target !== "object" || target === null) return null;
  const { closest } = target as TargetLike;
  if (typeof closest !== "function") return null;
  const found = closest.call(target, SWITCH_TARGET_SELECTOR);
  return typeof found === "object" && found !== null ? (found as SwitchElementLike) : null;
}

function resolveSwitchId(element: SwitchElementLike): SwitchId {
  const value = element.getAttribute?.("data-switch-id");
  return value === "dot" || value === "dash" ? value : "primary";
}

/**
 * Listens on the window target in the capture phase, so switch targets can come
 * and go with the UI without re-binding.
 *
 * `onPointerCancel` is called just before the `up` that a cancel or a lost
 * capture causes, so the hub can record the release cause.
 */
export function createPointerSource(
  windowTarget: EventTarget_,
  clock: Clock,
  sink: Sink,
  options?: { onPointerCancel?: () => void },
): PointerSource {
  let started = false;
  let inProgress: { pointerId: number; switchId: SwitchId } | null = null;
  const capture = { capture: true };

  function emit(type: "down" | "up", switchId: SwitchId): void {
    sink({ type, switchId, source: "pointer", timestamp: clock.now() });
  }

  const onPointerDown = (raw: unknown): void => {
    const event = raw as PointerEventLike;
    const element = findSwitchTarget(event.target);
    if (!element || typeof event.pointerId !== "number") return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (inProgress) return;
    event.preventDefault?.();
    try {
      element.setPointerCapture?.(event.pointerId);
    } catch {
      // Capture can fail (for example for a pointer that already ended). The press goes on;
      // pointercancel and the hub's blur handling still end it.
    }
    inProgress = { pointerId: event.pointerId, switchId: resolveSwitchId(element) };
    emit("down", inProgress.switchId);
  };

  const onPointerUp = (raw: unknown): void => {
    const event = raw as PointerEventLike;
    if (!inProgress || event.pointerId !== inProgress.pointerId) return;
    const { switchId } = inProgress;
    inProgress = null;
    emit("up", switchId);
  };

  const onPointerCancel = (raw: unknown): void => {
    const event = raw as PointerEventLike;
    if (!inProgress || event.pointerId !== inProgress.pointerId) return;
    const { switchId } = inProgress;
    inProgress = null;
    options?.onPointerCancel?.();
    emit("up", switchId);
  };

  const onSuppress = (raw: unknown): void => {
    const event = raw as PointerEventLike;
    if (findSwitchTarget(event.target)) event.preventDefault?.();
  };

  const handlers: ReadonlyArray<[string, (event: unknown) => void]> = [
    ["pointerdown", onPointerDown],
    ["pointerup", onPointerUp],
    ["pointercancel", onPointerCancel],
    ["lostpointercapture", onPointerCancel],
    ["contextmenu", onSuppress],
    ["selectstart", onSuppress],
    ["dragstart", onSuppress],
  ];

  return {
    start() {
      if (started) return;
      started = true;
      for (const [type, handler] of handlers) windowTarget.addEventListener(type, handler, capture);
    },
    stop() {
      if (!started) return;
      started = false;
      for (const [type, handler] of handlers)
        windowTarget.removeEventListener(type, handler, capture);
      inProgress = null;
    },
    reset() {
      inProgress = null;
    },
  };
}

/**
 * Props that mark an element as a switch target: `<div {...switchTargetProps()} />`.
 * The matching rules in `src/ui/theme.css` apply `touch-action: none` and `user-select: none`;
 * the inline style repeats them so an element works without the stylesheet.
 */
export function switchTargetProps(switchId?: "dot" | "dash"): {
  "data-switch-target": "true";
  "data-switch-id"?: "dot" | "dash";
  style: { touchAction: "none"; userSelect: "none" };
} {
  return {
    "data-switch-target": "true",
    ...(switchId ? { "data-switch-id": switchId } : {}),
    style: { touchAction: "none", userSelect: "none" },
  };
}
