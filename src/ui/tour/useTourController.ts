import { useEffect, useMemo, useSyncExternalStore } from "react";
import { createTourController } from "./tour-controller";
import type { TourControllerDeps, TourSnapshot } from "./tour-controller";
import type { TourExit, TourMode } from "./tour-nav";

/**
 * React binding for the tour controller. `deps` and `onExit` must be stable between renders; a
 * new mode or opening card starts a new controller.
 */
export function useTourController(
  deps: TourControllerDeps,
  mode: TourMode,
  card: number,
  onExit: (exit: TourExit) => void,
): TourSnapshot {
  const controller = useMemo(() => createTourController(deps, { mode, card }), [deps, mode, card]);

  useEffect(() => {
    controller.start();
    return () => controller.stop();
  }, [controller]);
  useEffect(() => controller.onExit(onExit), [controller, onExit]);

  return useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
}
