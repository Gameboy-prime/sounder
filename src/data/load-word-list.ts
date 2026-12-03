/**
 * Lazy loader for the bundled word list.
 *
 * The dynamic import makes the list its own build chunk, outside the initial JavaScript. It is
 * served from the app's own origin and precached by the service worker, so it loads offline.
 * This is the only module that references ./word-list.
 */
export function loadWordListText(): Promise<string> {
  return import("./word-list").then((module) => module.WORD_LIST_TEXT);
}
