import { useEffect, useMemo, useSyncExternalStore } from "react";
import { createLearnController } from "./learn-controller";
import type { LearnControllerDeps, LearnOpening } from "./learn-controller-types";
import type { LearnSnapshot } from "./learn-snapshot";

export interface LearnCallbacks {
  readonly onLeave: () => void;
  readonly onAlarm: () => void;
}

/**
 * React binding for the learn controller. `deps` and `opening` must be stable between renders;
 * the App builds them once per visit.
 */
export function useLearnController(
  deps: LearnControllerDeps,
  opening: LearnOpening,
  { onLeave, onAlarm }: LearnCallbacks,
): LearnSnapshot {
  const controller = useMemo(() => createLearnController(deps, opening), [deps, opening]);

  useEffect(() => {
    controller.start();
    return () => controller.stop();
  }, [controller]);

  useEffect(() => controller.onLeave(onLeave), [controller, onLeave]);
  useEffect(() => controller.onAlarm(onAlarm), [controller, onAlarm]);

  return useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
}
