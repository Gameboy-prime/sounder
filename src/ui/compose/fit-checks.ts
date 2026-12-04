/**
 * Whether Compose's two long texts fit. They read the browser's own measurements, so they run
 * only in the page (`useFittedStep`).
 */

/** Pixels of difference that are rounding. */
const ROUNDING = 1;

/** The message box shows all of its text without scrolling. */
export function messageFits(box: HTMLElement): boolean {
  return box.scrollHeight <= box.clientHeight + ROUNDING;
}

/**
 * The newest log entry is on one line. A second line would take its height from the Morse
 * tree, which is already at its smallest on a short phone.
 */
export function newestEntryOnOneLine(log: HTMLElement): boolean {
  const entry = log.querySelector<HTMLElement>(".log__entry--latest");
  if (!entry) return true;
  const lineHeight = parseFloat(getComputedStyle(entry).lineHeight);
  return Number.isNaN(lineHeight) || entry.offsetHeight <= lineHeight * 1.5;
}
