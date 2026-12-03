import { useEffect, useMemo, useSyncExternalStore } from "react";
import { createSettingsController } from "./settings-controller";
import type { SettingsControllerDeps } from "./settings-controller";
import type { SettingsSnapshot } from "./settings-snapshot";

/**
 * React binding for the Settings_Controller. `deps` must be stable between renders (the App
 * shell builds it once); each visit to the screen starts at the group list.
 */
export function useSettingsController(
  deps: SettingsControllerDeps,
  onLeave?: () => void,
): SettingsSnapshot {
  const controller = useMemo(() => createSettingsController(deps), [deps]);

  useEffect(() => {
    controller.start();
    return () => controller.stop();
  }, [controller]);

  useEffect(() => {
    if (!onLeave) return undefined;
    return controller.onLeave(onLeave);
  }, [controller, onLeave]);

  return useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
}
