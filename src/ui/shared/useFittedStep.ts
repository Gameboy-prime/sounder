import { useLayoutEffect } from "react";
import type { RefObject } from "react";
import { firstFittingStep } from "./fit-step";

/**
 * Sets `data-fit` on the element to the largest step at which its text fits (`fits` is asked
 * about the element at each step). It runs before first paint and again whenever `text`
 * changes or a resize observer reports the box has changed size (the window turns, the text
 * size changes), so a wrong size is never seen. Where the browser cannot measure (a test DOM
 * with no layout) every step fits and the text keeps its normal size.
 *
 * The attribute is set on the DOM directly: it is a measured style, not state anything else
 * reads.
 */
export function useFittedStep(
  ref: RefObject<HTMLElement | null>,
  fits: (element: HTMLElement) => boolean,
  text: string,
): void {
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    const fit = () => {
      element.dataset["fit"] = firstFittingStep((step) => {
        element.dataset["fit"] = step;
        return fits(element);
      });
    };
    fit();
    if (typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(fit);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref, fits, text]);
}
