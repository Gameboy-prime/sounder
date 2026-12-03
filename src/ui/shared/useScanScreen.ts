import { useEffect, useMemo, useSyncExternalStore } from "react";
import { createScanScreenController } from "./scan-screen-controller";
import type {
  ScanScreenDeps,
  ScanScreenOptions,
  ScanScreenSnapshot,
} from "./scan-screen-controller";
import type { ScanItemView } from "./ScanList";

export interface ScanScreenCallbacks<T extends ScanItemView> {
  readonly onChoose: (item: T) => void;
  readonly onBack: () => void;
}

/**
 * React binding for a Scan_Screen_Controller. `deps` and `options.items` must be stable between
 * renders; a new list starts a new controller with its highlight at `initialIndex`.
 */
export function useScanScreen<T extends ScanItemView>(
  deps: ScanScreenDeps,
  options: ScanScreenOptions<T>,
  { onChoose, onBack }: ScanScreenCallbacks<T>,
): ScanScreenSnapshot<T> {
  const { title, items, initialIndex } = options;
  const controller = useMemo(
    () =>
      createScanScreenController(deps, {
        title,
        items,
        ...(initialIndex === undefined ? {} : { initialIndex }),
      }),
    [deps, title, items, initialIndex],
  );

  useEffect(() => {
    controller.start();
    return () => controller.stop();
  }, [controller]);

  useEffect(() => controller.onChoose(onChoose), [controller, onChoose]);
  useEffect(() => controller.onBack(onBack), [controller, onBack]);

  return useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
}
