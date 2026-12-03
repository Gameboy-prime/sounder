import { createContext, useContext, useSyncExternalStore } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";

/**
 * The reduced motion in force, resolved by the App from the Settings choice and the system
 * (Follow system, On, Off). Null where no App provides it, as in a component test.
 */
export const ReducedMotionContext = createContext<boolean | null>(null);

function subscribe(listener: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return () => {};
  const media = window.matchMedia(QUERY);
  media.addEventListener("change", listener);
  return () => media.removeEventListener("change", listener);
}

function getSnapshot(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia(QUERY).matches
  );
}

/** True when motion should be reduced: the App's resolved setting, or the system's when there is no App. */
export function useReducedMotion(): boolean {
  const resolved = useContext(ReducedMotionContext);
  const system = useSyncExternalStore(subscribe, getSnapshot, () => false);
  return resolved ?? system;
}
