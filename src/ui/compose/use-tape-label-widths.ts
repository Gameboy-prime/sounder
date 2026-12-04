import { useLayoutEffect, useState } from "react";
import type { RefObject } from "react";
import { flushSync } from "react-dom";

function measureLabels(strip: HTMLElement): ReadonlyMap<number, number> {
  const measured = new Map<number, number>();
  strip.querySelectorAll<HTMLElement>("[data-label-key]").forEach((label) => {
    measured.set(Number(label.dataset["labelKey"]), label.offsetWidth);
  });
  return measured;
}

function sameWidths(a: ReadonlyMap<number, number>, b: ReadonlyMap<number, number>): boolean {
  if (a.size !== b.size) return false;
  for (const [key, width] of b) if (a.get(key) !== width) return false;
  return true;
}

/**
 * The width each label takes on screen, by group key. The tape is laid out in px from these, so
 * a long label ("delete word") gets the room it needs whatever font and size the stylesheet
 * gives it. A resize observer reports a label when it first shows and whenever its size
 * changes (its text arrives, the window or the text size changes). The browser reports before
 * it paints and the update is applied at once, so a label is never seen at a wrong place.
 *
 * Each label carries `data-label-key`, the key of its group (see Tape.tsx). `labelKeys` names
 * the labels now on the tape, so the observer follows them as they come and go.
 */
export function useTapeLabelWidths(
  strip: RefObject<HTMLElement | null>,
  labelKeys: string,
): ReadonlyMap<number, number> {
  const [widths, setWidths] = useState<ReadonlyMap<number, number>>(new Map());
  useLayoutEffect(() => {
    const root = strip.current;
    // A browser without ResizeObserver keeps the minimum label width, which fits every letter.
    if (!root || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      const measured = measureLabels(root);
      flushSync(() => setWidths((before) => (sameWidths(before, measured) ? before : measured)));
    });
    root.querySelectorAll("[data-label-key]").forEach((label) => observer.observe(label));
    return () => observer.disconnect();
  }, [strip, labelKeys]);
  return widths;
}
