/**
 * Test helpers for the App shell's PWA modules. Never imported by production code.
 */
import type { Sink, SwitchEvent } from "../input";
import type { PwaAdapter, PwaListeners } from "./pwa-status";

/** A hub that records its sinks so a test can push switch events. */
export function fakeHub() {
  const sinks = new Set<Sink>();
  return {
    subscribe(sink: Sink) {
      sinks.add(sink);
      return () => {
        sinks.delete(sink);
      };
    },
    emit(type: SwitchEvent["type"], timestamp = 0) {
      for (const sink of [...sinks])
        sink({ type, switchId: "primary", source: "keyboard", timestamp });
    },
    get size() {
      return sinks.size;
    },
  };
}

/** A PwaAdapter whose callbacks the test fires by hand. `calls` records start and applyUpdate. */
export function fakeAdapter() {
  let listeners: PwaListeners | null = null;
  const calls: string[] = [];
  const adapter: PwaAdapter = {
    start(next) {
      calls.push("start");
      listeners = next;
    },
    applyUpdate() {
      calls.push("applyUpdate");
      return Promise.resolve();
    },
  };
  return {
    adapter,
    calls,
    offlineReady: () => listeners?.onOfflineReady(),
    needRefresh: () => listeners?.onNeedRefresh(),
    registerError: (error: unknown) => listeners?.onRegisterError(error),
  };
}
