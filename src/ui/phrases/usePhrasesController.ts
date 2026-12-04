import { useEffect, useMemo, useSyncExternalStore } from "react";
import { createPhrasesController } from "./phrases-controller";
import type {
  PhrasesController,
  PhrasesControllerDeps,
  PhrasesSnapshot,
} from "./phrases-controller";

/**
 * React binding for the phrases controller. `deps` must be stable between renders (the App
 * shell builds it once); the controller is built once per `deps` object, so each visit to the
 * screen starts at the first item with no "Last said" line.
 */
export function usePhrasesController(
  deps: PhrasesControllerDeps,
  onLeave?: () => void,
): { snapshot: PhrasesSnapshot; controller: PhrasesController } {
  const controller = useMemo(() => createPhrasesController(deps), [deps]);

  useEffect(() => {
    controller.start();
    return () => controller.stop();
  }, [controller]);

  useEffect(() => {
    if (!onLeave) return undefined;
    return controller.onLeave(onLeave);
  }, [controller, onLeave]);

  const snapshot = useSyncExternalStore(
    controller.subscribe,
    controller.getSnapshot,
    controller.getSnapshot,
  );
  return { snapshot, controller };
}
