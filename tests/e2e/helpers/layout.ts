/**
 * Layout checks for end-to-end tests: on a screen, does the content stay clear of the controls
 * (status line, hold meter, key) and the header, and is every piece of text fully visible?
 *
 * The check runs inside the page, so it measures what the browser drew, not what the CSS says.
 * Only a scan list may hide part of its content by scrolling, because the program scrolls it
 * to the highlight; nothing else may be clipped, since the operator cannot scroll.
 */

import type { Page } from "@playwright/test";

/** One overlap or clipped piece of text, described so a failing run says where to look. */
export type LayoutProblem = string;

/** Pixels of overlap or overhang that are rounding, not a defect. */
const TOLERANCE = 1;

interface MeasureOptions {
  readonly tolerance: number;
  readonly wholeList: boolean;
}

/**
 * Measures the screen in the browser, so this function must not use anything outside itself.
 * `wholeList` asks that every row of a scan list is fully in view, for short lists.
 */
function measure({ tolerance, wholeList }: MeasureOptions): LayoutProblem[] {
  interface Box {
    left: number;
    top: number;
    right: number;
    bottom: number;
  }
  const problems: string[] = [];
  const page = document.querySelector(".screen__page");
  if (!page) return ["There is no .screen__page on this screen"];

  const toBox = (rect: DOMRect): Box => ({
    left: rect.left,
    top: rect.top,
    right: rect.right,
    bottom: rect.bottom,
  });
  const intersects = (a: Box, b: Box): boolean =>
    Math.min(a.right, b.right) - Math.max(a.left, b.left) > tolerance &&
    Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > tolerance;
  const inside = (inner: Box, outer: Box): boolean =>
    inner.left >= outer.left - tolerance &&
    inner.top >= outer.top - tolerance &&
    inner.right <= outer.right + tolerance &&
    inner.bottom <= outer.bottom + tolerance;
  const name = (element: Element): string => {
    // SVG elements have no string `className`, so read the attribute.
    const first = (element.getAttribute("class") ?? "").split(" ")[0];
    return `${element.tagName.toLowerCase()}${first ? `.${first}` : ""}`;
  };
  const clips = (element: Element): boolean => {
    const style = getComputedStyle(element);
    return style.overflowX !== "visible" || style.overflowY !== "visible";
  };
  const isHidden = (element: Element): boolean => {
    const rect = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    return (
      style.display === "none" ||
      style.visibility === "hidden" ||
      style.clip !== "auto" ||
      (rect.width <= 1 && rect.height <= 1)
    );
  };

  const controls = [...document.querySelectorAll(".screen__controls")];
  const headers = [
    ...document.querySelectorAll(
      ".switch-screen__header, .switch-screen__heading, .compose__header",
    ),
  ];
  const regions = [
    ...controls.map((element) => ({ element, label: "the controls" })),
    ...headers.map((element) => ({ element, label: "the header" })),
  ];
  const apart = (element: Element) => regions.some((region) => region.element.contains(element));

  const viewport: Box = { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
  for (const element of controls) {
    if (!inside(toBox(element.getBoundingClientRect()), viewport)) {
      problems.push(`${name(element)} runs off the screen`);
    }
  }

  /** The box an element is drawn in: its own, cut by every ancestor that clips. */
  const visibleBox = (element: Element): Box | null => {
    const box = toBox(element.getBoundingClientRect());
    for (let up = element.parentElement; up; up = up.parentElement) {
      if (!clips(up)) continue;
      const clip = toBox(up.getBoundingClientRect());
      box.left = Math.max(box.left, clip.left);
      box.top = Math.max(box.top, clip.top);
      box.right = Math.min(box.right, clip.right);
      box.bottom = Math.min(box.bottom, clip.bottom);
    }
    return box.right - box.left > 0 && box.bottom - box.top > 0 ? box : null;
  };

  // 1. Nothing in the content is drawn over the controls or the header. Only the outermost
  // element that overlaps is reported; its children overlap with it.
  const reported = new Set<Element>();
  for (const element of page.querySelectorAll("*")) {
    if (apart(element) || isHidden(element)) continue;
    const box = visibleBox(element);
    if (!box) continue;
    for (const region of regions) {
      if (!intersects(box, toBox(region.element.getBoundingClientRect()))) continue;
      const parent = element.parentElement;
      if (!parent || !reported.has(parent)) {
        problems.push(`${name(element)} overlaps ${region.label} (${name(region.element)})`);
      }
      reported.add(element);
    }
  }

  // 2. Every piece of text is whole: inside the screen and inside every box that clips it.
  const walker = document.createTreeWalker(page, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent?.trim() ?? "";
    const owner = node.parentElement;
    if (!text || !owner || isHidden(owner)) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    const rect = range.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) continue;
    const box = toBox(rect);
    const label = `"${text.slice(0, 40)}"`;
    // A scan list scrolls to its highlight, so a row away from it may be out of view, unless
    // the screen's list is short enough that the operator should see every row at once.
    const item = owner.closest(".scan-item");
    const list = owner.closest(".scan-list");
    const scrolledAway =
      !wholeList &&
      list !== null &&
      item !== null &&
      !item.classList.contains("is-highlighted") &&
      !inside(box, toBox(list.getBoundingClientRect()));
    if (scrolledAway) continue;
    if (!inside(box, viewport)) problems.push(`${label} runs off the screen`);
    for (let up: Element | null = owner; up; up = up.parentElement) {
      if (!clips(up) || up.classList.contains("screen")) continue;
      if (!inside(box, toBox(up.getBoundingClientRect()))) {
        problems.push(`${label} is cut off by ${name(up)}`);
      }
    }
  }
  return problems;
}

/** Everything wrong with the current screen's layout; an empty list means it is sound. */
export function layoutProblems(
  page: Page,
  options: { wholeList?: boolean } = {},
): Promise<LayoutProblem[]> {
  return page.evaluate(measure, { tolerance: TOLERANCE, wholeList: options.wholeList ?? false });
}
