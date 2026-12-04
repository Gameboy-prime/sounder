import { useEffect, useMemo, useSyncExternalStore } from "react";
import { createComposeController } from "./compose-controller";
import type {
  ComposeController,
  ComposeControllerDeps,
  ComposeSnapshot,
} from "./compose-controller-types";
import type { NavigationTarget } from "./menu-registry";

export interface ComposeControllerCallbacks {
  /** Called when a menu item asks for another screen (the Phrases item). */
  readonly onNavigate?: (target: NavigationTarget) => void;
}

/**
 * React binding for the compose controller. `deps` must be stable between renders (create
 * it once, for example in the App shell); the controller is built once per `deps` object.
 */
export function useComposeController(
  deps: ComposeControllerDeps,
  callbacks?: ComposeControllerCallbacks,
): {
  snapshot: ComposeSnapshot;
  controller: ComposeController;
} {
  const controller = useMemo(() => createComposeController(deps), [deps]);
  const onNavigate = callbacks?.onNavigate;

  useEffect(() => {
    controller.start();
    return () => controller.stop();
  }, [controller]);

  useEffect(() => {
    if (!onNavigate) return undefined;
    return controller.onNavigate(onNavigate);
  }, [controller, onNavigate]);

  const snapshot = useSyncExternalStore(
    controller.subscribe,
    controller.getSnapshot,
    controller.getSnapshot,
  );
  return { snapshot, controller };
}
