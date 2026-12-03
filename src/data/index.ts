/**
 * Static data bundles. No network calls; nothing here imports other src/ folders.
 *
 *   shorthand.ts       built-in shorthand ("ty" → "thank you"), in the initial bundle
 *   blocklist.ts       words never offered as suggestions, in the initial bundle
 *   load-word-list.ts  loads word-list.ts lazily as its own chunk
 *
 * word-list.ts is never re-exported here, so it stays out of the initial JavaScript.
 * Every data file is listed in NOTICE.md with source and licence.
 *
 *   default-phrases.ts the nine Default_Phrases, in the initial bundle
 *   lessons.ts         the six lessons' letters and practice words, in the initial bundle
 */

export { BUILT_IN_SHORTHAND } from "./shorthand";
export { DEFAULT_PHRASES } from "./default-phrases";
export { BLOCKLIST } from "./blocklist";
export { LESSONS } from "./lessons";
export type { LessonDefinition, PracticeItem } from "./lessons";
export { loadWordListText } from "./load-word-list";
