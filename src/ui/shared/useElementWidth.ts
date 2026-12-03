import { useLayoutEffect, useState } from "react";
import type { RefObject } from "react";

/**
 * The content width of an element in px, kept current with a ResizeObserver. Measured
 * before first paint, so there is no flash of a wrong size. Returns `fallback` where
 * the width cannot be measured (for example in a test DOM with no layout).
 */
export function useElementWidth(ref: RefObject<HTMLElement | null>, fallback: number): number {
  const [width, setWidth] = useState(fallback);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    const measure = () => {
      const measured = element.getBoundingClientRect().width;
      if (measured > 0)
        setWidth((previous) => (Math.abs(previous - measured) < 0.5 ? previous : measured));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);

  return width;
}
