/**
 * Compose layer public surface
 *
 * Message composition logic: writing, editing, suggestions, shorthand, log.
 * No React imports. The UI subscribes to state exposed from here.
 *
 * Modules to implement:
 *   composer    — message state reducer (add char, delete char/word, clear, speak)
 *   suggestions — word completions from vocabulary + operator history
 *   shorthand   — abbreviation expansion ("ty" → "thank you")
 *   log         — conversation log (append spoken message, clear)
 *
 * Composer invariants (from morse-engine.md):
 *   - Delete after adding a character returns the message to what it was.
 *   - Accepting a suggestion leaves the message ending in that word + one space.
 *   - Expanding shorthand never changes text before the shorthand token.
 *   - Speaking moves the message to the log unchanged (trimmed), leaves composer empty.
 */

export type {} from "./types";
