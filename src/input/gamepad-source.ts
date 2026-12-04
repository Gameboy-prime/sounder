import type {
  Clock,
  EventTarget_,
  GamepadConfig,
  GamepadProvider,
  GamepadSnapshot,
  Scheduler,
  Sink,
  SwitchId,
  SwitchingMode,
} from "./types";
import { defaultGamepadConfig } from "./types";

export interface GamepadSource {
  start(): void;
  stop(): void;
  setMode(mode: SwitchingMode): void;
  setConfig(config: GamepadConfig): void;
  /**
   * Forgets the press in progress without emitting. The button stays in the
   * baseline, so it must be released and pressed again to start a new press.
   */
  reset(): void;
}

function pressedSet(snapshot: GamepadSnapshot): Set<number> {
  const pressed = new Set<number>();
  snapshot.buttons.forEach((button, index) => {
    if (button.pressed) pressed.add(index);
  });
  return pressed;
}

function validate(config: GamepadConfig): void {
  for (const [name, list] of Object.entries(config)) {
    for (const button of list ?? []) {
      if (!Number.isInteger(button) || button < 0) {
        throw new Error(
          `Gamepad ${name} must hold button indices of 0 or more, got ${String(button)}.`,
        );
      }
    }
  }
}

export function createGamepadSource(
  gamepadEventTarget: EventTarget_,
  scheduler: Scheduler,
  clock: Clock,
  gamepadProvider: GamepadProvider,
  sink: Sink,
  options?: { mode?: SwitchingMode; config?: GamepadConfig },
): GamepadSource {
  let mode: SwitchingMode = options?.mode ?? "one-switch";
  let config: GamepadConfig = options?.config ?? defaultGamepadConfig;
  validate(config);
  let cancelFrame: (() => void) | null = null;
  let started = false;
  /** Buttons seen pressed on the last look, per gamepad index. */
  let baseline = new Map<number, Set<number>>();
  let inProgress: { gamepadIndex: number; button: number; switchId: SwitchId } | null = null;

  function read(): readonly GamepadSnapshot[] {
    try {
      return gamepadProvider();
    } catch {
      // Some browsers throw outside a secure context; no pads read this frame, keyboard and
      // pointer still work.
      return [];
    }
  }

  function resolve(button: number): SwitchId | null {
    if (mode === "one-switch") {
      const list = config.buttons;
      return !list || list.length === 0 || list.includes(button) ? "primary" : null;
    }
    const dotButtons = config.dotButtons ?? defaultGamepadConfig.dotButtons;
    const dashButtons = config.dashButtons ?? defaultGamepadConfig.dashButtons;
    if (dotButtons?.includes(button)) return "dot";
    if (dashButtons?.includes(button)) return "dash";
    return null;
  }

  function emit(type: "down" | "up", switchId: SwitchId): void {
    sink({ type, switchId, source: "gamepad", timestamp: clock.now() });
  }

  function release(): void {
    if (!inProgress) return;
    const { switchId } = inProgress;
    inProgress = null;
    emit("up", switchId);
  }

  /** Takes the buttons held right now as the baseline, so none of them fires a `down`. */
  function refreshBaseline(): void {
    const next = new Map<number, Set<number>>();
    for (const snapshot of read()) {
      if (snapshot.connected) next.set(snapshot.index, pressedSet(snapshot));
    }
    baseline = next;
  }

  function poll(): void {
    const snapshots = [...read()].sort((a, b) => a.index - b.index);
    const live = snapshots.filter((s) => s.connected);

    if (inProgress) {
      const holder = live.find((s) => s.index === inProgress?.gamepadIndex);
      if (!holder || !pressedSet(holder).has(inProgress.button)) release();
    }

    const next = new Map<number, Set<number>>();
    for (const snapshot of live) {
      const pressed = pressedSet(snapshot);
      const previous = baseline.get(snapshot.index);
      // A gamepad seen for the first time is baseline only: buttons held at connection do not fire.
      if (previous && !inProgress) {
        for (const button of [...pressed].sort((a, b) => a - b)) {
          if (previous.has(button)) continue;
          const switchId = resolve(button);
          if (switchId === null) continue;
          inProgress = { gamepadIndex: snapshot.index, button, switchId };
          emit("down", switchId);
          break;
        }
      }
      next.set(snapshot.index, pressed);
    }
    baseline = next;
  }

  function frame(): void {
    // Register the next frame first so a throwing sink cannot stop polling.
    cancelFrame = scheduler.requestFrame(frame);
    poll();
  }

  const onConnection = (): void => refreshBaseline();

  return {
    start() {
      if (started) return;
      started = true;
      refreshBaseline();
      gamepadEventTarget.addEventListener("gamepadconnected", onConnection);
      gamepadEventTarget.addEventListener("gamepaddisconnected", onConnection);
      cancelFrame = scheduler.requestFrame(frame);
    },
    stop() {
      if (!started) return;
      started = false;
      gamepadEventTarget.removeEventListener("gamepadconnected", onConnection);
      gamepadEventTarget.removeEventListener("gamepaddisconnected", onConnection);
      cancelFrame?.();
      cancelFrame = null;
      inProgress = null;
      baseline = new Map();
    },
    setMode(next) {
      mode = next;
    },
    setConfig(next) {
      validate(next);
      config = next;
    },
    reset() {
      inProgress = null;
    },
  };
}
