import { createGamepadSource } from "./gamepad-source";
import { createKeyboardSource } from "./keyboard-source";
import { createPointerSource } from "./pointer-source";
import type {
  Clock,
  DocumentTarget,
  EventTarget_,
  GamepadConfig,
  GamepadProvider,
  KeyboardConfig,
  ReleaseCause,
  Scheduler,
  Sink,
  SwitchEvent,
  SwitchId,
  SwitchSource,
  SwitchingMode,
} from "./types";

export interface SwitchHub {
  /** Starts the enabled sources and the blur and visibility listeners. Idempotent. */
  start(): void;
  /** Ends a press in flight with an `up`, then stops every source and removes every listener. */
  stop(): void;
  /** The one funnel every source, including a future blink source, delivers into. */
  push(event: SwitchEvent): void;
  subscribe(sink: Sink): () => void;
  getEnabledSources(): ReadonlySet<SwitchSource>;
  setEnabledSources(sources: ReadonlySet<SwitchSource>): void;
  onEnabledChange(listener: (sources: ReadonlySet<SwitchSource>) => void): () => void;
  getFirstSource(): SwitchSource | null;
  resetFirstSource(): void;
  onFirstSource(listener: (source: SwitchSource) => void): () => void;
  /** The cause of the last `up` the hub made on its own, or null before any. */
  getReleaseCause(): ReleaseCause | null;
  setSwitchingMode(mode: SwitchingMode): void;
  /** Throws on an invalid config before changing any state. */
  setKeyboardConfig(config: KeyboardConfig): void;
  /** Throws on an invalid config before changing any state. */
  setGamepadConfig(config: GamepadConfig): void;
}

export interface SwitchHubEnvironment {
  windowTarget: EventTarget_;
  documentTarget: DocumentTarget;
  gamepadEventTarget: EventTarget_;
  clock: Clock;
  scheduler: Scheduler;
  /** Frames for the gamepad poll when they should run only while a gamepad is connected. */
  gamepadScheduler?: Scheduler;
  gamepadProvider: GamepadProvider;
}

const DEFAULT_ENABLED: readonly SwitchSource[] = ["keyboard", "pointer", "gamepad"];

export function createSwitchHub(
  env: SwitchHubEnvironment,
  options?: { enabledSources?: ReadonlySet<SwitchSource> },
): SwitchHub {
  let enabled = new Set<SwitchSource>(options?.enabledSources ?? DEFAULT_ENABLED);
  let pressInFlight: { switchId: SwitchId; source: SwitchSource } | null = null;
  let lastTimestamp = Number.NEGATIVE_INFINITY;
  let firstSource: SwitchSource | null = null;
  let releaseCause: ReleaseCause | null = null;
  let started = false;
  let mode: SwitchingMode = "one-switch";
  const sinks = new Set<Sink>();
  const firstSourceListeners = new Set<(source: SwitchSource) => void>();
  const enabledListeners = new Set<(sources: ReadonlySet<SwitchSource>) => void>();

  function push(event: SwitchEvent): void {
    if (!enabled.has(event.source)) return;
    if (event.type === "down") {
      if (pressInFlight) return;
      pressInFlight = { switchId: event.switchId, source: event.source };
    } else {
      if (
        !pressInFlight ||
        pressInFlight.switchId !== event.switchId ||
        pressInFlight.source !== event.source
      ) {
        return;
      }
      pressInFlight = null;
    }
    lastTimestamp = Math.max(event.timestamp, lastTimestamp);
    const emitted: SwitchEvent = { ...event, timestamp: lastTimestamp };
    for (const sink of [...sinks]) sink(emitted);
    if (event.type === "down" && firstSource === null) {
      firstSource = event.source;
      for (const listener of [...firstSourceListeners]) listener(event.source);
    }
  }

  const keyboard = createKeyboardSource(env.windowTarget, env.clock, push);
  const pointer = createPointerSource(env.windowTarget, env.clock, push, {
    onPointerCancel: () => {
      if (pressInFlight?.source === "pointer") releaseCause = "pointer-cancel";
    },
  });
  const gamepad = createGamepadSource(
    env.gamepadEventTarget,
    env.gamepadScheduler ?? env.scheduler,
    env.clock,
    env.gamepadProvider,
    push,
  );
  const sources: ReadonlyArray<[SwitchSource, { start(): void; stop(): void }]> = [
    ["keyboard", keyboard],
    ["pointer", pointer],
    ["gamepad", gamepad],
  ];

  /** Sources forget a press the hub has ended, so only a fresh press starts a new one. */
  function resetSources(): void {
    keyboard.reset();
    pointer.reset();
    gamepad.reset();
  }

  /** Ends the press in flight with an `up` and no cause. */
  function flush(): void {
    if (!pressInFlight) return;
    push({ type: "up", ...pressInFlight, timestamp: env.clock.now() });
    resetSources();
  }

  function forcedRelease(cause: ReleaseCause): void {
    if (pressInFlight) {
      releaseCause = cause;
      push({ type: "up", ...pressInFlight, timestamp: env.clock.now() });
    }
    resetSources();
  }

  const onBlur = (): void => forcedRelease("window-blur");
  const onVisibility = (): void => {
    if (env.documentTarget.visibilityState === "hidden") forcedRelease("tab-hide");
  };

  return {
    start() {
      if (started) return;
      started = true;
      env.windowTarget.addEventListener("blur", onBlur);
      env.documentTarget.addEventListener("visibilitychange", onVisibility);
      for (const [name, source] of sources) if (enabled.has(name)) source.start();
    },
    stop() {
      if (!started) return;
      flush();
      started = false;
      env.windowTarget.removeEventListener("blur", onBlur);
      env.documentTarget.removeEventListener("visibilitychange", onVisibility);
      for (const [, source] of sources) source.stop();
    },
    push,
    subscribe(sink) {
      sinks.add(sink);
      return () => {
        sinks.delete(sink);
      };
    },
    getEnabledSources() {
      return new Set(enabled);
    },
    setEnabledSources(next) {
      const nextSet = new Set(next);
      if (pressInFlight && !nextSet.has(pressInFlight.source)) flush();
      for (const [name, source] of sources) {
        if (enabled.has(name) && !nextSet.has(name)) source.stop();
        if (!enabled.has(name) && nextSet.has(name) && started) source.start();
      }
      enabled = nextSet;
      for (const listener of [...enabledListeners]) listener(new Set(enabled));
    },
    onEnabledChange(listener) {
      enabledListeners.add(listener);
      return () => {
        enabledListeners.delete(listener);
      };
    },
    getFirstSource() {
      return firstSource;
    },
    resetFirstSource() {
      firstSource = null;
    },
    onFirstSource(listener) {
      firstSourceListeners.add(listener);
      return () => {
        firstSourceListeners.delete(listener);
      };
    },
    getReleaseCause() {
      return releaseCause;
    },
    setSwitchingMode(next) {
      if (next === mode) return;
      mode = next;
      flush();
      keyboard.setMode(next);
      gamepad.setMode(next);
    },
    setKeyboardConfig(config) {
      keyboard.setConfig(config);
    },
    setGamepadConfig(config) {
      gamepad.setConfig(config);
    },
  };
}
