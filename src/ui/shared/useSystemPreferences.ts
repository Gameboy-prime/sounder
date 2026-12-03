import { useSyncExternalStore } from "react";
import type { SystemPreferences } from "./display-preferences";

const QUERIES = {
  moreContrast: "(prefers-contrast: more)",
  light: "(prefers-color-scheme: light)",
  reducedMotion: "(prefers-reduced-motion: reduce)",
} as const;

const NONE: SystemPreferences = { moreContrast: false, light: false, reducedMotion: false };

function media(query: string): MediaQueryList | null {
  return typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia(query)
    : null;
}

function subscribe(listener: () => void): () => void {
  const lists = Object.values(QUERIES)
    .map(media)
    .filter((list): list is MediaQueryList => list !== null);
  for (const list of lists) list.addEventListener("change", listener);
  return () => {
    for (const list of lists) list.removeEventListener("change", listener);
  };
}

let cached: SystemPreferences = NONE;

/** The system's preferences right now, for code outside React (the Settings "(system)" label). */
export function readSystemPreferences(): SystemPreferences {
  return getSnapshot();
}

/** The same object while nothing changed, as useSyncExternalStore requires. */
function getSnapshot(): SystemPreferences {
  const next: SystemPreferences = {
    moreContrast: media(QUERIES.moreContrast)?.matches ?? false,
    light: media(QUERIES.light)?.matches ?? false,
    reducedMotion: media(QUERIES.reducedMotion)?.matches ?? false,
  };
  if (
    next.moreContrast !== cached.moreContrast ||
    next.light !== cached.light ||
    next.reducedMotion !== cached.reducedMotion
  ) {
    cached = next;
  }
  return cached;
}

/** The system's contrast, colour scheme and motion preferences, followed until Settings says otherwise. */
export function useSystemPreferences(): SystemPreferences {
  return useSyncExternalStore(subscribe, getSnapshot, () => NONE);
}
