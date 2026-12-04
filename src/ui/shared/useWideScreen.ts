import { useSyncExternalStore } from "react";

/** The width from which every screen uses the two-column laptop layout (desktop-layout.css). */
const QUERY = "(min-width: 1024px)";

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

/** True on a laptop or desktop width, where there is room for more than the phone layout shows. */
export function useWideScreen(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, () => false);
}
