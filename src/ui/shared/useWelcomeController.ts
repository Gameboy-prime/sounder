import { useEffect, useMemo, useSyncExternalStore } from "react";
import { createWelcomeController } from "./welcome-controller";
import type { WelcomeControllerDeps, WelcomeSnapshot } from "./welcome-controller";

/**
 * React binding for the Welcome controller. `deps` must be stable between renders. `onWake` is
 * called when the first press ends.
 */
export function useWelcomeController(
  deps: WelcomeControllerDeps,
  onWake: () => void,
): WelcomeSnapshot {
  const controller = useMemo(() => createWelcomeController(deps), [deps]);

  useEffect(() => {
    controller.start();
    return () => controller.stop();
  }, [controller]);
  useEffect(() => controller.onWake(onWake), [controller, onWake]);

  return useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
}
