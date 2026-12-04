import { createContext, useContext, useSyncExternalStore } from "react";
import type { SwitchSource } from "../../input";
import type { LiveAnnouncement } from "./announce";
import { DEFAULT_PRESS_CONTROL } from "./keyboard-detection";
import type { PressControl, PressControlSource } from "./keyboard-detection";
import type { StrayKeyNotice } from "./stray-key-notice";

/**
 * Names the control in use, built by the App from the stored settings and the device. Without
 * an App, as in a component test, the control is the space bar.
 */
export const PressControlContext = createContext<PressControlSource>(() => DEFAULT_PRESS_CONTROL);

/** The stray-key notice, from the App. Null where no App provides it. */
export const StrayKeyContext = createContext<StrayKeyNotice | null>(null);

const NEVER = (): (() => void) => () => {};
const NOTHING = (): null => null;

/** What to press, for the source in use now (null before the first press). */
export function usePressControl(activeSource: SwitchSource | null): PressControl {
  return useContext(PressControlContext)(activeSource);
}

/** The stray-key notice to show in the status line, or null. */
export function useStrayKeyNotice(): LiveAnnouncement | null {
  const notice = useContext(StrayKeyContext);
  return useSyncExternalStore(
    notice?.subscribe ?? NEVER,
    notice?.getSnapshot ?? NOTHING,
    notice?.getSnapshot ?? NOTHING,
  );
}
