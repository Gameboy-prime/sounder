/**
 * Compose layer public surface
 *
 * Message composition logic. No React imports. The UI subscribes to state from here.
 *
 * Implemented: composer (message, conversation log, tape history).
 * Later specs: suggestions, shorthand.
 *
 * Composer invariants (from morse-engine.md):
 *   - Delete after adding a character returns the message to what it was.
 *   - Accepting a suggestion leaves the message ending in that word + one space.
 *   - Expanding shorthand never changes text before the shorthand token.
 *   - Speaking moves the message to the log unchanged (trimmed), leaves composer empty.
 */

export type {
  ComposerAction,
  ComposerEvent,
  ComposerInput,
  ComposerResult,
  ComposerState,
  LogEntry,
  MenuCommand,
  TapeEntry,
} from "./types";
export { composerReduce, initialComposerState, sentenceCase } from "./composer";
