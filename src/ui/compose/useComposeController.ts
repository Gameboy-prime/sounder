import { useEffect, useMemo, useSyncExternalStore } from "react";
import { createComposeController } from "./compose-controller";
import type { ComposeController, ComposeControllerDeps, ComposeSnapshot } from "./compose-controller";

/**
 * React binding for the compose controller. `deps` must be stable between renders (create
 * it once, for example in the App shell); the controller is built once per `deps` object.
 */
export function useComposeController(deps: ComposeControllerDeps): {
  snapshot: ComposeSnapshot;
  controller: ComposeController;
} {
  const controller = useMemo(() => createComposeController(deps), [deps]);

  useEffect(() => {
    controller.start();
    return () => controller.stop();
  }, [controller]);

  const snapshot = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  return { snapshot, controller };
}
