/**
 * Compose layer public surface: what other folders use.
 *
 * Message composition logic, the vocabulary rules and the suggestions. No React imports; the
 * UI subscribes to state from here.
 *
 * Composer invariants (from morse-engine.md):
 *   - Delete after adding a character returns the message to what it was.
 *   - Accepting a suggestion leaves the message ending in that word + one space.
 *   - Expanding shorthand never changes text before the shorthand token.
 *   - Speaking moves the message to the log unchanged (trimmed), leaves composer empty.
 */

export type { ComposerEvent, ComposerInput, ComposerState, LogEntry, TapeEntry } from "./types";
export { acceptText, composerReduce } from "./composer";
export { createSession, keyWithSession } from "./session";
export type { AdaptiveSnapshot, Session } from "./session";
export { createVocabularyRules } from "./vocabulary";
export * from "./suggest";
