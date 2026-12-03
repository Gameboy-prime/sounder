import { useLayoutEffect } from "react";
import type { Theme } from "../state";
import { THEME_CLASS } from "../ui/shared/display-preferences";

export interface DocumentDisplay {
  readonly theme: Theme;
  readonly textScale: number;
  /** The resolved reduced motion. */
  readonly reducedMotion: boolean;
  /** True when the operator chose Off, which wins over the system's request for reduced motion. */
  readonly motionForced: boolean;
}

const THEME_CLASSES = Object.values(THEME_CLASS).filter((name): name is string => name !== null);

/**
 * Puts the theme class, the text size and the motion classes on the document root, in a layout
 * effect so a change shows in the same frame (Requirements 10.2 and 10.4). Each runs only when
 * its own value changes, so nothing else that sets a root class is undone on every render.
 */
export function useDocumentDisplay({
  theme,
  textScale,
  reducedMotion,
  motionForced,
}: DocumentDisplay): void {
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.classList.remove(...THEME_CLASSES);
    const name = THEME_CLASS[theme];
    if (name !== null) root.classList.add(name);
  }, [theme]);

  useLayoutEffect(() => {
    document.documentElement.style.setProperty("--text-scale", String(textScale));
  }, [textScale]);

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("motion-reduced", reducedMotion);
    root.classList.toggle("motion-full", motionForced);
  }, [reducedMotion, motionForced]);
}
