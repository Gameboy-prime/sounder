import { useLayoutEffect, useState } from "react";
import type { RefObject } from "react";

/**
 * The height of an element in px, kept current with a ResizeObserver. Returns 0 where it
 * cannot be measured (for example in a test DOM with no layout).
 */
export function useElementHeight(ref: RefObject<HTMLElement | null>): number {
  const [height, setHeight] = useState(0);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    const measure = () => {
      const measured = element.getBoundingClientRect().height;
      setHeight((previous) => (Math.abs(previous - measured) < 0.5 ? previous : measured));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);

  return height;
}
