/**
 * Compose layer public surface
 *
 * Message composition logic. No React imports. The UI subscribes to state from here.
 *
 * Implemented: composer (message, conversation log, tape history), suggestions and
 * shorthand (pure logic in ./suggest, re-exported below).
 *
 * Composer invariants (from morse-engine.md):
 *   - Delete after adding a character returns the message to what it was.
 *   - Accepting a suggestion leaves the message ending in that word + one space.
 *   - Expanding shorthand never changes text before the shorthand token.
 *   - Speaking moves the message to the log unchanged (trimmed), leaves composer empty.
 */

export type {
  AcceptSuggestion,
  ComposerAction,
  ComposerEvent,
  ComposerInput,
  ComposerResult,
  ComposerState,
  LogEntry,
  LogPhrase,
  MenuCommand,
  TapeEntry,
} from "./types";
export { acceptText, composerReduce, initialComposerState, sentenceCase } from "./composer";
export { createSession } from "./session";
export type { Session, SourceTiming } from "./session";
export * from "./suggest";
